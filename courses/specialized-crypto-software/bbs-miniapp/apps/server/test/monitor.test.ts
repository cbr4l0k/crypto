import { describe, expect, test } from "bun:test";
import {
	type CreateChallengeResponse,
	type IssueCredentialResponse,
	type MonitorSnapshot,
	present,
} from "@me/protocol";
import { createAppContext } from "../src/app";
import { mintTelegramInitData } from "../src/auth";
import type { TelegramClient } from "../src/bot/telegram";
import { AppDatabase } from "../src/db";
import { loadConfig } from "../src/env";

const TEST_BOT_TOKEN = "9999999999:SENTINEL_BOT_TOKEN_DO_NOT_LEAK_XYZ";
const TEST_SEED =
	"abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";

function createFakeTelegram(): TelegramClient {
	return {
		async getMe() {
			return {
				id: 1,
				is_bot: true,
				first_name: "BBSBot",
				username: "bbs_monitor_bot",
			};
		},
		async setMyCommands() {},
		async setChatMenuButton() {},
		async setWebhook() {},
		async deleteWebhook() {},
		async getUpdates() {
			return [];
		},
		async sendMessage() {},
		async answerCallbackQuery() {},
	};
}

function createTestContext(extraEnv: Record<string, string> = {}) {
	const config = loadConfig({
		NODE_ENV: "test",
		BOT_TOKEN: TEST_BOT_TOKEN,
		BOT_MODE: "polling",
		BOT_USERNAME: "bbs_monitor_bot",
		MINIAPP_SHORT_NAME: "pass",
		ISSUER_SEED: TEST_SEED,
		ADMIN_IDS: "112233445",
		DB_PATH: ":memory:",
		...extraEnv,
	});
	const db = new AppDatabase(":memory:");
	const telegram = createFakeTelegram();
	const ctx = createAppContext(config, { db, telegram });
	return { ctx, db };
}

describe("Monitor privacy, telemetry, and SSE", () => {
	test("privacy leak guard: zero PII, secrets, raw IDs, signatures, or proof bytes in snapshot or monitor_events", async () => {
		const { ctx, db } = createTestContext();
		try {
			const holderUser = {
				id: 987654321,
				first_name: "ZZ_SECRET_HOLDER_NAME",
				username: "zz_secret_handle",
				is_premium: true,
				language_code: "es",
			};
			const verifierUser = {
				id: 112233445,
				first_name: "ZZ_SECRET_VERIFIER",
				username: "zz_verifier_handle",
				is_premium: false,
				language_code: "en",
			};

			const holderInitData = mintTelegramInitData(holderUser, TEST_BOT_TOKEN);
			const verifierInitData = mintTelegramInitData(
				verifierUser,
				TEST_BOT_TOKEN,
			);

			// 1. Issue credential
			const issueRes = await ctx.handleApiRequest(
				new Request("http://localhost/api/credentials", {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						Authorization: `tma ${holderInitData}`,
					},
					body: JSON.stringify({ ageOver18: true }),
				}),
			);
			expect(issueRes.status).toBe(200);
			const issued = (await issueRes.json()) as IssueCredentialResponse;

			// 2. Create full-profile challenge (discloses all 7 attributes!)
			const chalRes = await ctx.handleApiRequest(
				new Request("http://localhost/api/challenges", {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						Authorization: `tma ${verifierInitData}`,
					},
					body: JSON.stringify({ policyId: "full-profile" }),
				}),
			);
			expect(chalRes.status).toBe(200);
			const created = (await chalRes.json()) as CreateChallengeResponse;

			// 3. Submit valid full-profile presentation
			const presentation = present(
				issued.issuer,
				issued.credential,
				created.challenge,
				[
					"first_name",
					"username",
					"is_premium",
					"language",
					"tier",
					"age_over_18",
					"valid_until",
				],
			);
			const presRes = await ctx.handleApiRequest(
				new Request(
					`http://localhost/api/challenges/${created.challenge.id}/presentations`,
					{
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify(presentation),
					},
				),
			);
			expect(presRes.status).toBe(200);

			// 4. Replay attempt (triggers presentation.rejected)
			const replayRes = await ctx.handleApiRequest(
				new Request(
					`http://localhost/api/challenges/${created.challenge.id}/presentations`,
					{
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify(presentation),
					},
				),
			);
			expect(replayRes.status).toBe(409);

			// 5. Admin /grant command
			await ctx.botHandlers.handleUpdate({
				update_id: 501,
				message: {
					message_id: 1,
					from: verifierUser,
					chat: { id: verifierUser.id, type: "private" },
					text: "/grant 987654321 speaker",
				},
			});

			// Fetch monitor snapshot
			const snapRes = await ctx.handleApiRequest(
				new Request("http://localhost/api/monitor/snapshot?range=1h"),
			);
			expect(snapRes.status).toBe(200);
			const snapshot = (await snapRes.json()) as MonitorSnapshot;
			const snapshotJson = JSON.stringify(snapshot);
			const allRowsJson = JSON.stringify(db.getRecentMonitorEvents(500));

			const forbiddenSentinels = [
				"ZZ_SECRET_HOLDER_NAME",
				"zz_secret_handle",
				"987654321",
				"ZZ_SECRET_VERIFIER",
				"zz_verifier_handle",
				"112233445",
				TEST_BOT_TOKEN,
				TEST_SEED,
				created.challenge.id,
				created.challenge.nonce,
				created.challenge.audience,
				issued.credential.signature,
				presentation.proof,
				holderInitData,
				verifierInitData,
			];

			for (const secret of forbiddenSentinels) {
				expect(snapshotJson).not.toContain(secret);
				expect(allRowsJson).not.toContain(secret);
			}

			// Verify expected telemetry counts and anonymized refs
			expect(snapshot.totals.credentialsIssued).toBe(1);
			expect(snapshot.totals.holders).toBe(1);
			expect(snapshot.totals.challengesCreated).toBe(1);
			expect(snapshot.totals.verified).toBe(1);
			expect(snapshot.perf.signMs.count).toBe(1);
			expect(snapshot.perf.verifyMs.count).toBe(1);
			expect(snapshot.challenges).toHaveLength(1);
			expect(snapshot.challenges[0]!.ref).toMatch(/^c-[0-9a-f]{8}$/);
			expect(snapshot.challenges[0]!.status).toBe("verified");
			expect(snapshot.rejections.CHALLENGE_CONSUMED).toBe(1);

			const types = snapshot.recent.map((e) => e.type);
			expect(types).toContain("credential.issued");
			expect(types).toContain("challenge.created");
			expect(types).toContain("presentation.verified");
			expect(types).toContain("presentation.rejected");
			expect(types).toContain("tier.granted");
			expect(types).toContain("bot.command");
		} finally {
			ctx.monitor.stop();
			db.close();
		}
	});

	test("SSE stream replays missed events, streams live events, and emits resync on pruned cursor", async () => {
		const { ctx, db } = createTestContext();
		try {
			const e1 = ctx.monitor.emit("tier.granted", { changed: true })!;
			const e2 = ctx.monitor.emit("tier.granted", { changed: true })!;
			expect(e2.id).toBeGreaterThan(e1.id);

			// 1. Open stream with ?after=e1.id -> should replay e2 and stream e3 live
			const ac = new AbortController();
			const streamRes = await ctx.handleApiRequest(
				new Request(`http://localhost/api/monitor/stream?after=${e1.id}`, {
					signal: ac.signal,
				}),
			);
			expect(streamRes.status).toBe(200);
			expect(streamRes.headers.get("content-type")).toContain(
				"text/event-stream",
			);

			const reader = streamRes.body!.getReader();
			const decoder = new TextDecoder();

			// Emit a live event right after connecting
			const e3 = ctx.monitor.emit("bot.notified", { ok: true })!;

			let buffer = "";
			for (let i = 0; i < 6; i++) {
				const chunk = await reader.read();
				if (chunk.done) break;
				buffer += decoder.decode(chunk.value, { stream: true });
				if (buffer.includes(`"id":${e3.id}`)) break;
			}

			expect(buffer).toContain("retry: 3000");
			expect(buffer).toContain(`id: ${e2.id}\nevent: monitor`);
			expect(buffer).toContain(`id: ${e3.id}\nevent: monitor`);
			expect(buffer).not.toContain(`id: ${e1.id}\nevent: monitor`);

			ac.abort();
			await reader.cancel();

			// 2. Prune older events and test resync on stale Last-Event-ID
			const futureMs = Date.now() + 365 * 24 * 60 * 60_000;
			db.pruneMonitorEvents(futureMs, 20000);
			const e4 = ctx.monitor.emit("bot.notified", { ok: false })!;
			expect(e4.id).toBeGreaterThan(e3.id);

			const ac2 = new AbortController();
			const resyncRes = await ctx.handleApiRequest(
				new Request("http://localhost/api/monitor/stream", {
					headers: { "Last-Event-ID": String(e1.id) },
					signal: ac2.signal,
				}),
			);
			const reader2 = resyncRes.body!.getReader();
			let buf2 = "";
			for (let i = 0; i < 4; i++) {
				const chunk = await reader2.read();
				if (chunk.done) break;
				buf2 += decoder.decode(chunk.value, { stream: true });
				if (buf2.includes("event: resync")) break;
			}
			expect(buf2).toContain("event: resync");
			expect(buf2).toContain("cursor_expired");
			ac2.abort();
			await reader2.cancel();

			// 3. Replay > 64 events (regression test for 63-event highWaterMark bug)
			for (let i = 0; i < 120; i++) {
				ctx.monitor.emit("bot.notified", { ok: true });
			}
			const ac3 = new AbortController();
			const bigRes = await ctx.handleApiRequest(
				new Request(`http://localhost/api/monitor/stream?after=${e4.id}`, {
					signal: ac3.signal,
				}),
			);
			const reader3 = bigRes.body!.getReader();
			const firstChunk = await reader3.read();
			const replayedText = decoder.decode(firstChunk.value, { stream: false });
			const eventMatches = replayedText.match(/event: monitor/g) ?? [];
			expect(eventMatches.length).toBe(120);
			ac3.abort();
			await reader3.cancel();

			// 4. Cursor ahead of maxId -> emits resync
			const ac4 = new AbortController();
			const aheadRes = await ctx.handleApiRequest(
				new Request("http://localhost/api/monitor/stream?after=999999", {
					signal: ac4.signal,
				}),
			);
			const reader4 = aheadRes.body!.getReader();
			const aheadChunk = await reader4.read();
			const aheadText = decoder.decode(aheadChunk.value, { stream: false });
			expect(aheadText).toContain("event: resync");
			expect(aheadText).toContain("cursor_expired");
			ac4.abort();
			await reader4.cancel();
		} finally {
			ctx.monitor.stop();
			db.close();
		}
	});

	test("expiry scanner emits challenge.expired and MONITOR=off disables endpoints", async () => {
		const { ctx, db } = createTestContext();
		try {
			const baseNow = Date.now();
			// Initialize expiry cursor at baseNow
			expect(ctx.monitor.scanExpiredChallenges(baseNow)).toBe(0);

			// Create a challenge that expires at baseNow + 1000
			db.createChallenge({
				id: "expiring-challenge-id",
				nonce: "nonce-123",
				audience: "bbs-pass:v:1",
				verifierTgId: 1,
				policyId: "adult",
				keyId: ctx.issuer.keyId,
				createdAtMs: baseNow,
				expiresAtMs: baseNow + 1000,
			});

			// Scan at baseNow + 2000 -> emits 1 challenge.expired event
			expect(ctx.monitor.scanExpiredChallenges(baseNow + 2000)).toBe(1);
			// Second scan at baseNow + 3000 -> emits 0 (already scanned)
			expect(ctx.monitor.scanExpiredChallenges(baseNow + 3000)).toBe(0);

			const snap = ctx.monitor.snapshot("1h", baseNow + 2500);
			const expEvent = snap.recent.find((e) => e.type === "challenge.expired");
			expect(expEvent).toBeDefined();
			expect(
				expEvent?.type === "challenge.expired" && expEvent.data.policyId,
			).toBe("adult");
		} finally {
			ctx.monitor.stop();
			db.close();
		}

		// MONITOR=off returns 404
		const off = createTestContext({ MONITOR: "off" });
		try {
			const res1 = await off.ctx.handleApiRequest(
				new Request("http://localhost/api/monitor/snapshot"),
			);
			const res2 = await off.ctx.handleApiRequest(
				new Request("http://localhost/api/monitor/stream"),
			);
			expect(res1.status).toBe(404);
			expect(res2.status).toBe(404);
		} finally {
			off.ctx.monitor.stop();
			off.db.close();
		}
	});
});
