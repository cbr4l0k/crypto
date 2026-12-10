import { afterEach, describe, expect, test } from "bun:test";
import {
	type CreateChallengeResponse,
	type GetChallengeResponse,
	type IssueCredentialResponse,
	type IssuerInfo,
	present,
	type SubmitPresentationResponse,
	verifyCredential,
} from "@me/protocol";
import { createAppContext } from "../src/app";
import { mintTelegramInitData, verifyTelegramInitData } from "../src/auth";
import type { TelegramClient, TgUpdate } from "../src/bot/telegram";
import { loadConfig, type ServerConfig } from "../src/env";

function makeMockTelegram() {
	const sent: { chatId: number; text: string; inlineKeyboard?: unknown }[] = [];
	const answered: { id: string; text?: string }[] = [];
	const client: TelegramClient = {
		async getMe() {
			return { id: 999, is_bot: true, first_name: "BBS Pass Bot", username: "bbs_pass_bot" };
		},
		async setMyCommands() {},
		async setChatMenuButton() {},
		async sendMessage(params) {
			sent.push({ chatId: params.chatId, text: params.text, inlineKeyboard: params.inlineKeyboard });
		},
		async answerCallbackQuery(id, text) {
			answered.push({ id, text });
		},
		async getUpdates() {
			return [];
		},
		async setWebhook() {},
		async deleteWebhook() {},
	};
	return { client, sent, answered };
}

function makeTestConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
	return {
		...loadConfig({
			NODE_ENV: "development",
			BOT_TOKEN: "123456:TEST_BOT_TOKEN_SECRET",
			BOT_USERNAME: "bbs_pass_bot",
			MINIAPP_SHORT_NAME: "pass",
			PUBLIC_URL: "https://demo.example.com",
			BOT_MODE: "disabled",
			ISSUER_SEED: "a".repeat(64),
			DB_PATH: ":memory:",
			ADMIN_IDS: "1001",
			DEV_AUTH: "0",
		}),
		...overrides,
	};
}

describe("Telegram initData HMAC verification", () => {
	const token = "123456:TEST_BOT_TOKEN_SECRET";

	test("accepts validly signed initData and rejects forged or expired data", () => {
		const now = 1_750_000_000;
		const valid = mintTelegramInitData(
			{ id: 42, first_name: "Ada", username: "ada", is_premium: true, language_code: "en" },
			token,
			now,
		);
		const ok = verifyTelegramInitData(valid, token, now + 10);
		expect(ok.ok).toBe(true);
		if (ok.ok) {
			expect(ok.data.user.id).toBe(42);
			expect(ok.data.user.is_premium).toBe(true);
		}

		// Wrong token fails
		const wrongToken = verifyTelegramInitData(valid, "999999:OTHER_TOKEN", now + 10);
		expect(wrongToken.ok).toBe(false);
		if (!wrongToken.ok) expect(wrongToken.code).toBe("UNAUTHORIZED");

		// Expired initData (> 24h) fails
		const expired = verifyTelegramInitData(valid, token, now + 90_000);
		expect(expired.ok).toBe(false);
		if (!expired.ok) expect(expired.code).toBe("INIT_DATA_EXPIRED");

		// Tampered user JSON fails
		const tampered = valid.replace("Ada", "Eve");
		const bad = verifyTelegramInitData(tampered, token, now + 10);
		expect(bad.ok).toBe(false);

		// Malformed percent-encoding returns UNAUTHORIZED without throwing
		const malformed = verifyTelegramInitData("user=%ZZ&hash=" + "0".repeat(64), token, now + 10);
		expect(malformed.ok).toBe(false);
		if (!malformed.ok) expect(malformed.code).toBe("UNAUTHORIZED");
	});
});

describe("Server env safety", () => {
	test("rejects DEV_AUTH in production or when PUBLIC_URL/BOT_TOKEN is set", () => {
		expect(() =>
			loadConfig({
				NODE_ENV: "production",
				DEV_AUTH: "1",
				BOT_TOKEN: "123:abc",
				ISSUER_SEED: "a".repeat(64),
			}),
		).toThrow(/DEV_AUTH/);

		expect(() =>
			loadConfig({
				NODE_ENV: "development",
				DEV_AUTH: "1",
				PUBLIC_URL: "https://tunnel.example.com",
				BOT_MODE: "disabled",
			}),
		).toThrow(/DEV_AUTH/);
	});

	test("rejects prototype-property policyIds like 'constructor'", async () => {
		const mockTg = makeMockTelegram();
		const config = makeTestConfig();
		const ctx = createAppContext(config, { telegram: mockTg.client });
		try {
			const initData = mintTelegramInitData({ id: 5001, first_name: "Eve" }, config.botToken);
			const res = await ctx.handleApiRequest(
				new Request("http://localhost/api/challenges", {
					method: "POST",
					headers: { Authorization: `tma ${initData}`, "Content-Type": "application/json" },
					body: JSON.stringify({ policyId: "constructor" }),
				}),
			);
			expect(res.status).toBe(400);
		} finally {
			ctx.db.close();
		}
	});
});

describe("Server API end-to-end", () => {
	const cleanups: (() => void)[] = [];

	afterEach(() => {
		while (cleanups.length > 0) {
			cleanups.pop()?.();
		}
	});

	test("full flow: issue -> create challenge -> anonymous presentation -> atomic single-use -> verifier notification", async () => {
		const mockTg = makeMockTelegram();
		const config = makeTestConfig({ botMode: "webhook", webhookSecret: "super_secret_webhook_token_1234" });
		const ctx = createAppContext(config, { telegram: mockTg.client });
		cleanups.push(() => ctx.db.close());

		const holderInitData = mintTelegramInitData(
			{ id: 2001, first_name: "Alice", username: "alice", is_premium: true, language_code: "en" },
			config.botToken,
		);
		const verifierInitData = mintTelegramInitData(
			{ id: 3001, first_name: "Bob", username: "bob_door", is_premium: false },
			config.botToken,
		);

		// 1. Fetch issuer info
		const issuerRes = await ctx.handleApiRequest(new Request("http://localhost/api/issuer"));
		expect(issuerRes.status).toBe(200);
		const issuer = (await issuerRes.json()) as IssuerInfo;

		// 2. Issue credential for Alice
		const issueRes = await ctx.handleApiRequest(
			new Request("http://localhost/api/credentials", {
				method: "POST",
				headers: {
					Authorization: `tma ${holderInitData}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify({ ageOver18: true }),
			}),
		);
		expect(issueRes.status).toBe(200);
		const { credential } = (await issueRes.json()) as IssueCredentialResponse;
		expect(verifyCredential(issuer, credential)).toBe(true);

		// 3. Verifier Bob creates a `premium` challenge
		const challengeRes = await ctx.handleApiRequest(
			new Request("http://localhost/api/challenges", {
				method: "POST",
				headers: {
					Authorization: `tma ${verifierInitData}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify({ policyId: "premium" }),
			}),
		);
		expect(challengeRes.status).toBe(200);
		const { challenge, deepLink } = (await challengeRes.json()) as CreateChallengeResponse;
		expect(deepLink).toBe(`https://t.me/bbs_pass_bot/pass?startapp=v_${challenge.id}`);

		// 4. Alice generates a selective-disclosure proof client-side (only is_premium + valid_until)
		const presentation = present(issuer, credential, challenge, ["is_premium", "valid_until"]);

		// 5. Submit WITHOUT Authorization header (anonymous!) + race a concurrent duplicate submission
		const submitUrl = `http://localhost/api/challenges/${challenge.id}/presentations`;
		const [resA, resB] = await Promise.all([
			ctx.handleApiRequest(
				new Request(submitUrl, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(presentation),
				}),
			),
			ctx.handleApiRequest(
				new Request(submitUrl, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(presentation),
				}),
			),
		]);

		const statuses = [resA.status, resB.status].sort();
		expect(statuses).toEqual([200, 409]);

		const okRes = resA.status === 200 ? resA : resB;
		const submitBody = (await okRes.json()) as SubmitPresentationResponse;
		expect(submitBody.ok).toBe(true);
		expect(submitBody.result.disclosed).toEqual({
			is_premium: "true",
			valid_until: credential.values.valid_until,
		});

		// 6. Owner (Bob) sees result; unauthenticated viewer does NOT see result
		const anonStatusRes = await ctx.handleApiRequest(
			new Request(`http://localhost/api/challenges/${challenge.id}`),
		);
		const anonStatus = (await anonStatusRes.json()) as GetChallengeResponse;
		expect(anonStatus.status).toBe("verified");
		expect(anonStatus.result).toBeUndefined();

		const ownerStatusRes = await ctx.handleApiRequest(
			new Request(`http://localhost/api/challenges/${challenge.id}`, {
				headers: { Authorization: `tma ${verifierInitData}` },
			}),
		);
		const ownerStatus = (await ownerStatusRes.json()) as GetChallengeResponse;
		expect(ownerStatus.status).toBe("verified");
		expect(ownerStatus.result?.disclosed.is_premium).toBe("true");

		// 7. Bot sent DM notification to Bob (3001)
		await Bun.sleep(10);
		expect(mockTg.sent.some((m) => m.chatId === 3001 && m.text.includes("Premium Check verified"))).toBe(
			true,
		);
	});

	test("invalid proof does not consume challenge until max attempts", async () => {
		const mockTg = makeMockTelegram();
		const config = makeTestConfig();
		const ctx = createAppContext(config, { telegram: mockTg.client });
		cleanups.push(() => ctx.db.close());

		const initData = mintTelegramInitData(
			{ id: 4001, first_name: "Charlie", is_premium: true },
			config.botToken,
		);

		const issueRes = await ctx.handleApiRequest(
			new Request("http://localhost/api/credentials", {
				method: "POST",
				headers: { Authorization: `tma ${initData}`, "Content-Type": "application/json" },
				body: JSON.stringify({ ageOver18: true }),
			}),
		);
		const { credential, issuer } = (await issueRes.json()) as IssueCredentialResponse;

		const chRes = await ctx.handleApiRequest(
			new Request("http://localhost/api/challenges", {
				method: "POST",
				headers: { Authorization: `tma ${initData}`, "Content-Type": "application/json" },
				body: JSON.stringify({ policyId: "adult" }),
			}),
		);
		const { challenge } = (await chRes.json()) as CreateChallengeResponse;

		// Submit a tampered presentation
		const validPres = present(issuer, credential, challenge, ["age_over_18", "valid_until"]);
		const badPres = {
			...validPres,
			disclosed: validPres.disclosed.map((d) =>
				d.index === 5 ? { ...d, value: "false" } : d,
			),
		};

		const badRes = await ctx.handleApiRequest(
			new Request(`http://localhost/api/challenges/${challenge.id}/presentations`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(badPres),
			}),
		);
		expect(badRes.status).toBe(422);

		// Challenge is STILL pending, so a valid presentation now succeeds
		const goodRes = await ctx.handleApiRequest(
			new Request(`http://localhost/api/challenges/${challenge.id}/presentations`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(validPres),
			}),
		);
		expect(goodRes.status).toBe(200);
	});

	test("bot webhook verifies secret header, deduplicates updates, and handles /verify + /grant", async () => {
		const mockTg = makeMockTelegram();
		const secret = "webhook_secret_token_for_testing_1234";
		const config = makeTestConfig({ botMode: "webhook", webhookSecret: secret });
		const ctx = createAppContext(config, { telegram: mockTg.client });
		cleanups.push(() => ctx.db.close());

		// Wrong secret -> 401
		const badSecretRes = await ctx.handleApiRequest(
			new Request("http://localhost/api/telegram/webhook", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"x-telegram-bot-api-secret-token": "wrong",
				},
				body: JSON.stringify({ update_id: 1 }),
			}),
		);
		expect(badSecretRes.status).toBe(401);

		// /start registers user 2002
		const startUpdate: TgUpdate = {
			update_id: 100,
			message: {
				message_id: 1,
				from: { id: 2002, first_name: "Dana", username: "dana" },
				chat: { id: 2002, type: "private" },
				text: "/start",
			},
		};
		const r1 = await ctx.handleApiRequest(
			new Request("http://localhost/api/telegram/webhook", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"x-telegram-bot-api-secret-token": secret,
				},
				body: JSON.stringify(startUpdate),
			}),
		);
		expect(r1.status).toBe(200);
		expect(mockTg.sent.length).toBe(1);

		// Duplicate update_id is ignored
		await ctx.handleApiRequest(
			new Request("http://localhost/api/telegram/webhook", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"x-telegram-bot-api-secret-token": secret,
				},
				body: JSON.stringify(startUpdate),
			}),
		);
		expect(mockTg.sent.length).toBe(1);

		// Admin (1001) runs /grant @dana speaker
		const grantUpdate: TgUpdate = {
			update_id: 101,
			message: {
				message_id: 2,
				from: { id: 1001, first_name: "Admin" },
				chat: { id: 1001, type: "private" },
				text: "/grant @dana speaker",
			},
		};
		await ctx.handleApiRequest(
			new Request("http://localhost/api/telegram/webhook", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"x-telegram-bot-api-secret-token": secret,
				},
				body: JSON.stringify(grantUpdate),
			}),
		);
		expect(ctx.db.getUserById(2002)?.tier).toBe("speaker");
	});
});
