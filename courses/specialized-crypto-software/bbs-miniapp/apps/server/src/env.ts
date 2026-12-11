import { randomBytes } from "node:crypto";

export type BotMode = "polling" | "webhook" | "disabled";
export type MonitorMode = "public" | "off";

export interface ServerConfig {
	port: number;
	hostname: string;
	nodeEnv: string;
	botToken: string;
	botUsername: string | null;
	miniAppShortName: string | null;
	publicUrl: string | null;
	botMode: BotMode;
	webhookSecret: string | null;
	issuerSeedHex: string;
	dbPath: string;
	adminIds: ReadonlySet<number>;
	devAuth: boolean;
	trustProxy: boolean;
	challengeTtlSeconds: number;
	credentialTtlDays: number;
	monitorMode: MonitorMode;
	monitorRetentionHours: number;
	monitorMaxEvents: number;
}

const HEX_64_RE = /^[0-9a-fA-F]{64,}$/;

export function parseAdminIds(raw: string | undefined): Set<number> {
	const set = new Set<number>();
	if (!raw) return set;
	for (const part of raw.split(",")) {
		const trimmed = part.trim();
		if (!trimmed) continue;
		const id = Number(trimmed);
		if (Number.isInteger(id) && id > 0) {
			set.add(id);
		}
	}
	return set;
}

export function loadConfig(
	env: Record<string, string | undefined> = process.env,
): ServerConfig {
	const nodeEnv = env.NODE_ENV ?? "production";
	const isProd = nodeEnv === "production";
	const devAuth = env.DEV_AUTH === "1" || env.DEV_AUTH === "true";

	const rawBotMode = env.BOT_MODE ?? (env.BOT_TOKEN ? "polling" : "disabled");
	if (
		rawBotMode !== "polling" &&
		rawBotMode !== "webhook" &&
		rawBotMode !== "disabled"
	) {
		throw new Error(
			`Invalid BOT_MODE "${rawBotMode}". Expected polling, webhook, or disabled.`,
		);
	}

	const publicUrl = env.PUBLIC_URL?.trim().replace(/\/$/, "") || null;
	const hasRealBotToken = Boolean(env.BOT_TOKEN?.trim());

	if (devAuth) {
		if (isProd) {
			throw new Error("DEV_AUTH cannot be enabled when NODE_ENV=production");
		}
		if (rawBotMode !== "disabled" || publicUrl || hasRealBotToken) {
			throw new Error(
				"DEV_AUTH can only be enabled for local browser dev (BOT_MODE=disabled, no PUBLIC_URL, no real BOT_TOKEN)",
			);
		}
	}

	const botToken =
		env.BOT_TOKEN?.trim() ||
		(devAuth ? "0000000000:DEV_LOCAL_BOT_TOKEN_ONLY" : "");
	if (rawBotMode !== "disabled" && !hasRealBotToken) {
		throw new Error(`BOT_TOKEN is required when BOT_MODE=${rawBotMode}`);
	}

	const webhookSecret = env.WEBHOOK_SECRET?.trim() || null;
	if (rawBotMode === "webhook") {
		if (!publicUrl) {
			throw new Error("PUBLIC_URL is required when BOT_MODE=webhook");
		}
		if (!webhookSecret || webhookSecret.length < 16) {
			throw new Error(
				"WEBHOOK_SECRET (>= 16 chars) is required when BOT_MODE=webhook",
			);
		}
	}

	let issuerSeedHex = env.ISSUER_SEED?.trim() ?? "";
	if (!issuerSeedHex) {
		if (isProd || rawBotMode !== "disabled" || publicUrl) {
			throw new Error(
				"ISSUER_SEED (>= 64 hex chars) is required when NODE_ENV=production, BOT_MODE!=disabled, or PUBLIC_URL is set",
			);
		}
		issuerSeedHex =
			env.DEV_RANDOM_SEED === "1"
				? randomBytes(32).toString("hex")
				: "11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff";
	} else if (!HEX_64_RE.test(issuerSeedHex) || issuerSeedHex.length % 2 !== 0) {
		throw new Error(
			"ISSUER_SEED must be an even-length hex string of at least 64 characters (32 bytes)",
		);
	}

	const port = Number(env.PORT ?? "3000");
	if (!Number.isInteger(port) || port < 0 || port > 65535) {
		throw new Error(`Invalid PORT "${env.PORT}"`);
	}

	const challengeTtlSeconds = Number(env.CHALLENGE_TTL_SECONDS ?? "300");
	if (
		!Number.isInteger(challengeTtlSeconds) ||
		challengeTtlSeconds < 10 ||
		challengeTtlSeconds > 86400
	) {
		throw new Error(
			`Invalid CHALLENGE_TTL_SECONDS "${env.CHALLENGE_TTL_SECONDS}"`,
		);
	}

	const credentialTtlDays = Number(env.CREDENTIAL_TTL_DAYS ?? "30");
	if (
		!Number.isInteger(credentialTtlDays) ||
		credentialTtlDays < 1 ||
		credentialTtlDays > 365
	) {
		throw new Error(`Invalid CREDENTIAL_TTL_DAYS "${env.CREDENTIAL_TTL_DAYS}"`);
	}

	const rawMonitorMode = (env.MONITOR ?? "public").trim().toLowerCase();
	if (rawMonitorMode !== "public" && rawMonitorMode !== "off") {
		throw new Error(
			`Invalid MONITOR "${env.MONITOR}". Expected public or off.`,
		);
	}

	const monitorRetentionHours = Number(env.MONITOR_RETENTION_HOURS ?? "168");
	if (
		!Number.isInteger(monitorRetentionHours) ||
		monitorRetentionHours < 1 ||
		monitorRetentionHours > 8760
	) {
		throw new Error(
			`Invalid MONITOR_RETENTION_HOURS "${env.MONITOR_RETENTION_HOURS}"`,
		);
	}

	const monitorMaxEvents = Number(env.MONITOR_MAX_EVENTS ?? "20000");
	if (
		!Number.isInteger(monitorMaxEvents) ||
		monitorMaxEvents < 100 ||
		monitorMaxEvents > 200000
	) {
		throw new Error(`Invalid MONITOR_MAX_EVENTS "${env.MONITOR_MAX_EVENTS}"`);
	}

	return {
		port,
		hostname: env.HOST ?? (devAuth ? "127.0.0.1" : "0.0.0.0"),
		nodeEnv,
		botToken,
		botUsername: env.BOT_USERNAME?.trim().replace(/^@/, "") || null,
		miniAppShortName: env.MINIAPP_SHORT_NAME?.trim() || null,
		publicUrl,
		botMode: rawBotMode,
		webhookSecret,
		issuerSeedHex,
		dbPath: env.DB_PATH?.trim() || "./data/bbs-pass.sqlite",
		adminIds: parseAdminIds(env.ADMIN_IDS),
		devAuth,
		trustProxy: env.TRUST_PROXY === "1" || env.TRUST_PROXY === "true",
		challengeTtlSeconds,
		credentialTtlDays,
		monitorMode: rawMonitorMode,
		monitorRetentionHours,
		monitorMaxEvents,
	};
}
