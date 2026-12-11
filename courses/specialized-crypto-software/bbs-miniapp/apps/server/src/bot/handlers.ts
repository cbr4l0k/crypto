import { randomBytes } from "node:crypto";
import {
	ATTRIBUTE_BY_KEY,
	type AttributeKey,
	encodeOnlineChallengeLink,
	extractChallengeIdFromStartParam,
	isPolicyId,
	isTier,
	POLICIES,
	POLICY_BY_ID,
	type PolicyId,
	toBase64Url,
	type VerificationResult,
} from "@me/protocol";
import type { AppDatabase } from "../db";
import type { ServerConfig } from "../env";
import type { IssuerService } from "../issuer";
import type { MonitorService } from "../monitor/service";
import type {
	BotCommand,
	InlineKeyboardButton,
	TelegramClient,
	TgUpdate,
} from "./telegram";

export const BOT_COMMANDS: BotCommand[] = [
	{ command: "start", description: "Open BBS Pass Mini App" },
	{ command: "pass", description: "View or issue your BBS+ credential" },
	{
		command: "verify",
		description: "Create a selective-disclosure proof request",
	},
	{
		command: "issuer",
		description: "Show issuer BLS12-381 public key & schema",
	},
	{ command: "help", description: "How BBS+ selective disclosure works" },
];

function escapeHtml(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}

export interface BotHandlerDeps {
	config: ServerConfig;
	db: AppDatabase;
	issuer: IssuerService;
	telegram: TelegramClient;
	getBotUsername: () => string | null;
	monitor?: MonitorService;
}

export function createBotHandlers(deps: BotHandlerDeps) {
	const { config, db, issuer, telegram, getBotUsername, monitor } = deps;

	function webAppUrl(query = ""): string | null {
		if (!config.publicUrl) return null;
		return query ? `${config.publicUrl}/?${query}` : `${config.publicUrl}/`;
	}

	function openAppButton(
		text: string,
		query = "",
	): InlineKeyboardButton[] | null {
		const url = webAppUrl(query);
		if (!url) return null;
		return [{ text, web_app: { url } }];
	}

	function createChallengeForUser(
		user: { id: number; first_name: string; username?: string },
		policyId: PolicyId,
	) {
		db.upsertUser(user);
		const nowMs = Date.now();
		const id = toBase64Url(randomBytes(12));
		const nonce = toBase64Url(randomBytes(32));
		const botUser = getBotUsername();
		const audience = botUser
			? `tg:${botUser}:v:${user.id}`
			: `bbs-pass:v:${user.id}`;
		const verifierLabel = user.username ? `@${user.username}` : user.first_name;

		const record = db.createChallenge({
			id,
			nonce,
			audience,
			verifierTgId: user.id,
			verifierLabel,
			policyId,
			keyId: issuer.keyId,
			createdAtMs: nowMs,
			expiresAtMs: nowMs + config.challengeTtlSeconds * 1000,
		});

		const policy = POLICY_BY_ID[policyId];
		monitor?.emit("challenge.created", {
			ref: monitor.refFor(id),
			policyId,
			origin: "bot",
			requiredKeys: [...policy.required],
			optionalKeys: [...policy.optional],
			ttlSeconds: config.challengeTtlSeconds,
			nonceBytes: 32,
		});

		const deepLink = encodeOnlineChallengeLink(
			id,
			botUser,
			config.miniAppShortName,
		);
		return { record, deepLink };
	}

	async function handleUpdate(update: TgUpdate): Promise<void> {
		if (db.isUpdateProcessed(update.update_id)) {
			return;
		}
		await processUpdate(update);
		db.markUpdateProcessed(update.update_id);
	}

	async function processUpdate(update: TgUpdate): Promise<void> {
		if (update.callback_query) {
			const cb = update.callback_query;
			const data = cb.data ?? "";
			if (data.startsWith("verify:")) {
				const policyId = data.slice("verify:".length);
				if (!isPolicyId(policyId)) {
					monitor?.emit("bot.command", {
						command: "verify",
						outcome: "usage",
						viaCallback: true,
						hasPayload: true,
					});
					await telegram.answerCallbackQuery(cb.id, "Unknown policy");
					return;
				}
				const policy = POLICY_BY_ID[policyId];
				const { record, deepLink } = createChallengeForUser(cb.from, policyId);
				monitor?.emit("bot.command", {
					command: "verify",
					outcome: "ok",
					viaCallback: true,
					hasPayload: true,
				});
				await telegram.answerCallbackQuery(cb.id, `Created ${policy.title}`);

				const chatId = cb.message?.chat.id ?? cb.from.id;
				const keyboard: InlineKeyboardButton[][] = [];
				const showQrRow = openAppButton(
					"Show QR & Live Status",
					`mode=verify&c=${record.challenge.id}`,
				);
				if (showQrRow) keyboard.push(showQrRow);
				if (deepLink.startsWith("https://t.me/")) {
					keyboard.push([{ text: "Open Proof Request Link", url: deepLink }]);
				}

				await telegram.sendMessage({
					chatId,
					parseMode: "HTML",
					text: [
						`<b>${escapeHtml(policy.title)}</b> challenge created`,
						`Required: <code>${escapeHtml(policy.required.join(", "))}</code>`,
						`Expires in ${Math.round(config.challengeTtlSeconds / 60)} min.`,
						"",
						`Share link or scan QR in the Mini App:`,
						`<code>${escapeHtml(deepLink)}</code>`,
					].join("\n"),
					...(keyboard.length > 0 ? { inlineKeyboard: keyboard } : {}),
				});
				return;
			}

			await telegram.answerCallbackQuery(cb.id);
			return;
		}

		const msg = update.message;
		if (!msg?.text || !msg.from) return;

		const chatId = msg.chat.id;
		const text = msg.text.trim();
		const [rawCmd, ...args] = text.split(/\s+/);
		if (!rawCmd?.startsWith("/")) return;

		const [cmdPart, targetBot] = rawCmd.split("@");
		const myBot = getBotUsername()?.toLowerCase();
		if (targetBot && myBot && targetBot.toLowerCase() !== myBot) {
			return;
		}
		const cmd = cmdPart?.toLowerCase() ?? "";

		if (cmd === "/start") {
			db.upsertUser(msg.from);
			const payload = args[0] ?? "";
			const challengeId = extractChallengeIdFromStartParam(payload);
			monitor?.emit("bot.command", {
				command: "start",
				outcome: "ok",
				viaCallback: false,
				hasPayload: payload.length > 0,
			});

			if (challengeId) {
				const row = openAppButton(
					"Respond with BBS+ Proof",
					`startapp=v_${challengeId}`,
				);
				await telegram.sendMessage({
					chatId,
					parseMode: "HTML",
					text: [
						"<b>Proof Request Received</b>",
						`Challenge ID: <code>${escapeHtml(challengeId)}</code>`,
						"Open the Mini App to review what attributes are requested and generate a zero-knowledge proof on your device.",
					].join("\n"),
					...(row ? { inlineKeyboard: [row] } : {}),
				});
				return;
			}

			const row = openAppButton("Open BBS Pass");
			await telegram.sendMessage({
				chatId,
				parseMode: "HTML",
				text: [
					"<b>Welcome to BBS Pass</b>",
					"A live proof-of-concept for <code>@me/bbs</code> (BBS+ selective-disclosure signatures on BLS12-381).",
					"",
					"• Issue a signed credential to your device",
					"• Prove attributes (e.g. Premium, 18+, Speaker tier) without revealing your name or handle",
					"• Scan & verify proofs via Telegram QR codes — online or completely offline",
				].join("\n"),
				...(row ? { inlineKeyboard: [row] } : {}),
			});
			return;
		}

		if (cmd === "/pass") {
			monitor?.emit("bot.command", {
				command: "pass",
				outcome: "ok",
				viaCallback: false,
				hasPayload: false,
			});
			const row = openAppButton("Open Wallet");
			await telegram.sendMessage({
				chatId,
				parseMode: "HTML",
				text: "Open your <b>BBS Pass Wallet</b> to issue, inspect, or present your credential.",
				...(row ? { inlineKeyboard: [row] } : {}),
			});
			return;
		}

		if (cmd === "/verify") {
			monitor?.emit("bot.command", {
				command: "verify",
				outcome: "ok",
				viaCallback: false,
				hasPayload: false,
			});
			const keyboard: InlineKeyboardButton[][] = POLICIES.map((policy) => [
				{
					text: `${policy.title} (${policy.required.length} attrs)`,
					callback_data: `verify:${policy.id}`,
				},
			]);
			await telegram.sendMessage({
				chatId,
				parseMode: "HTML",
				text: "<b>Create a Verification Challenge</b>\nPick a policy to generate a single-use nonce & QR code:",
				inlineKeyboard: keyboard,
			});
			return;
		}

		if (cmd === "/issuer") {
			monitor?.emit("bot.command", {
				command: "issuer",
				outcome: "ok",
				viaCallback: false,
				hasPayload: false,
			});
			const info = issuer.getIssuerInfo();
			await telegram.sendMessage({
				chatId,
				parseMode: "HTML",
				text: [
					"<b>BBS+ Issuer Public Key (BLS12-381 G2)</b>",
					`Schema: <code>${escapeHtml(info.schemaId)}</code>`,
					`Key ID: <code>${escapeHtml(info.keyId)}</code>`,
					`Fingerprint: <code>${escapeHtml(info.publicKeyFingerprint)}</code>`,
					`Public Key (96B base64url):`,
					`<code>${escapeHtml(info.publicKey)}</code>`,
				].join("\n"),
			});
			return;
		}

		if (cmd === "/grant") {
			if (!config.adminIds.has(msg.from.id)) {
				monitor?.emit("bot.command", {
					command: "grant",
					outcome: "denied",
					viaCallback: false,
					hasPayload: args.length > 0,
				});
				await telegram.sendMessage({
					chatId,
					text: "Only configured admins (ADMIN_IDS) can run /grant.",
				});
				return;
			}
			const target = args[0];
			const tier = args[1]?.toLowerCase();
			if (!target || !tier || !isTier(tier)) {
				monitor?.emit("bot.command", {
					command: "grant",
					outcome: "usage",
					viaCallback: false,
					hasPayload: args.length > 0,
				});
				await telegram.sendMessage({
					chatId,
					text: "Usage: /grant <@username | tg_id> <member | speaker | organizer>",
				});
				return;
			}
			if (/^\d+$/.test(target)) {
				const updated = db.setUserTierById(Number(target), tier);
				monitor?.emit("bot.command", {
					command: "grant",
					outcome: updated ? "ok" : "not_found",
					viaCallback: false,
					hasPayload: true,
				});
				if (updated) {
					monitor?.emit("tier.granted", { changed: true });
				}
				await telegram.sendMessage({
					chatId,
					text: updated
						? `Updated user ${target} to tier "${tier}". They can now re-issue their BBS Pass.`
						: `User ${target} not found yet. Ask them to /start or open the Mini App first.`,
				});
				return;
			}

			const res = db.setUserTierByUsername(target, tier);
			monitor?.emit("bot.command", {
				command: "grant",
				outcome: res.ok ? "ok" : res.reason,
				viaCallback: false,
				hasPayload: true,
			});
			if (res.ok) {
				monitor?.emit("tier.granted", { changed: true });
			}
			await telegram.sendMessage({
				chatId,
				text: res.ok
					? `Updated ${target} to tier "${tier}". They can now re-issue their BBS Pass.`
					: res.reason === "ambiguous"
						? `Multiple accounts matched ${target}. Grant by numeric Telegram ID instead: /grant <tg_id> ${tier}`
						: `User ${target} not found yet. Ask them to /start or open the Mini App first.`,
			});
			return;
		}

		if (cmd === "/help") {
			monitor?.emit("bot.command", {
				command: "help",
				outcome: "ok",
				viaCallback: false,
				hasPayload: false,
			});
			await telegram.sendMessage({
				chatId,
				parseMode: "HTML",
				text: [
					"<b>How BBS Pass Works</b>",
					"1. <b>Issue:</b> The bot verifies your Telegram <code>initData</code> and signs 7 attributes with BBS+ (BLS12-381). The credential stays on your device.",
					"2. <b>Selective Disclosure:</b> When a verifier asks for a proof, your browser runs <code>@me/bbs</code> locally to generate a zero-knowledge proof revealing only the selected attributes.",
					"3. <b>Unlinkable & Replay-Safe:</b> Every proof is freshly randomized and bound to the verifier's single-use nonce.",
					"4. <b>Online & Offline QR:</b> Scan challenge QRs with Telegram's native QR scanner, or verify offline phone-to-phone.",
				].join("\n"),
			});
			return;
		}

		if (msg.chat.type === "private") {
			monitor?.emit("bot.command", {
				command: "unknown",
				outcome: "usage",
				viaCallback: false,
				hasPayload: args.length > 0,
			});
			await telegram.sendMessage({
				chatId,
				text: "Unknown command. Try /start, /pass, /verify, /issuer, or /help.",
			});
		}
	}

	async function notifyVerifier(
		verifierTgId: number,
		policyId: PolicyId,
		result: VerificationResult,
	): Promise<void> {
		if (config.botMode === "disabled" || !config.botToken) return;
		const policy = POLICY_BY_ID[policyId];
		const disclosedLines = (
			Object.entries(result.disclosed) as [AttributeKey, string][]
		)
			.map(
				([k, v]) =>
					`• ${ATTRIBUTE_BY_KEY[k].label}: <code>${escapeHtml(v)}</code>`,
			)
			.join("\n");

		try {
			await telegram.sendMessage({
				chatId: verifierTgId,
				parseMode: "HTML",
				text: [
					`✅ <b>${escapeHtml(policy.title)} verified</b>`,
					disclosedLines,
					`Hidden attributes: ${result.undisclosedCount} (holder identity not revealed)`,
					`Proof size: ${result.proofBytes} bytes`,
				].join("\n"),
			});
			monitor?.emit("bot.notified", { ok: true });
		} catch (err) {
			monitor?.emit("bot.notified", { ok: false });
			// Swallow errors such as 403 when user blocked the bot
			console.warn(
				"[bot] Failed to notify verifier:",
				err instanceof Error ? err.message : err,
			);
		}
	}

	return {
		handleUpdate,
		notifyVerifier,
		createChallengeForUser,
	};
}
