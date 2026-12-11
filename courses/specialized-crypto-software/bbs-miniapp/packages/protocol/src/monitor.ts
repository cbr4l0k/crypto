import type { ErrorCode } from "./api";
import type {
	AttributeKey,
	AttributeSpec,
	Policy,
	PolicyId,
	SchemaId,
} from "./schema";

export const MONITOR_ROUTES = {
	page: "/monitor",
	snapshot: "/api/monitor/snapshot",
	stream: "/api/monitor/stream",
} as const;

export const MONITOR_SSE_EVENTS = {
	event: "monitor",
	live: "live",
	resync: "resync",
} as const;

export const BBS_CIPHERSUITE = "BBS_BLS12381G1_XMD:SHA-256_SSWU_RO_" as const;

/** One-way HMAC-SHA256 challenge reference ("c-" + 8 hex chars). Never the raw challenge ID. */
export type ChallengeRef = string;
export type MonitorRange = "1h" | "24h";
export type ChallengeOrigin = "miniapp" | "bot";
export type RejectStage = "precheck" | "parse" | "verify" | "consume";
export type RateLimitBucket = "issue" | "challenge" | "present" | "monitor";
export type BotCommandName =
	| "start"
	| "pass"
	| "verify"
	| "issuer"
	| "help"
	| "grant"
	| "unknown";
export type BotCommandOutcome =
	| "ok"
	| "denied"
	| "usage"
	| "not_found"
	| "ambiguous";
export type HttpMethodTemplate =
	| "GET"
	| "POST"
	| "PUT"
	| "PATCH"
	| "DELETE"
	| "HEAD"
	| "OPTIONS"
	| "other";
export type ApiRouteTemplate =
	| "/api/issuer"
	| "/api/credentials"
	| "/api/challenges"
	| "/api/challenges/:id"
	| "/api/challenges/:id/presentations"
	| "/api/telegram/webhook"
	| "/api/dev/init-data"
	| "other";

export interface MonitorEventMap {
	"system.started": {
		keyId: string;
		botMode: "polling" | "webhook" | "disabled";
	};
	"credential.issued": {
		keyId: string;
		attributeCount: number;
		signatureBytes: 80;
		signMs: number;
		validForDays: number;
	};
	"challenge.created": {
		ref: ChallengeRef;
		policyId: PolicyId;
		origin: ChallengeOrigin;
		requiredKeys: AttributeKey[];
		optionalKeys: AttributeKey[];
		ttlSeconds: number;
		nonceBytes: 32;
	};
	"presentation.verified": {
		ref: ChallengeRef;
		policyId: PolicyId;
		disclosedKeys: AttributeKey[];
		hiddenKeys: AttributeKey[];
		proofBytes: number;
		verifyMs: number;
		challengeAgeMs: number;
		attemptsBefore: number;
	};
	"presentation.rejected": {
		ref: ChallengeRef | null;
		policyId: PolicyId | null;
		code: ErrorCode;
		stage: RejectStage;
		attempts: number;
		verifyMs: number | null;
	};
	"challenge.expired": {
		ref: ChallengeRef;
		policyId: PolicyId;
		attempts: number;
	};
	"tier.granted": {
		changed: true;
	};
	"bot.command": {
		command: BotCommandName;
		outcome: BotCommandOutcome;
		viaCallback: boolean;
		hasPayload: boolean;
	};
	"bot.notified": {
		ok: boolean;
	};
	"http.rate_limited": {
		bucket: RateLimitBucket;
	};
	"http.error": {
		method: HttpMethodTemplate;
		route: ApiRouteTemplate;
		status: number;
		code: ErrorCode;
		durationMs: number;
	};
}

export type MonitorEventType = keyof MonitorEventMap;

export type MonitorEvent = {
	[K in MonitorEventType]: {
		id: number;
		ts: number;
		type: K;
		data: MonitorEventMap[K];
	};
}[MonitorEventType];

export interface Percentiles {
	count: number;
	p50: number;
	p95: number;
	max: number;
}

export interface SeriesBucket {
	t: number;
	issued: number;
	challenges: number;
	verified: number;
	rejected: number;
	expired: number;
	requests: number;
	errors: number;
}

export interface ChallengeSummary {
	ref: ChallengeRef;
	policyId: PolicyId;
	status: "pending" | "verified" | "expired";
	attempts: number;
	createdAt: number;
	expiresAt: number;
	verifiedAt: number | null;
}

export interface MonitorPolicyStats {
	policyId: PolicyId;
	created: number;
	verified: number;
	rejected: number;
	expired: number;
}

export interface MonitorDisclosureStats {
	key: AttributeKey;
	disclosed: number;
	hidden: number;
}

export interface MonitorSnapshot {
	v: 1;
	generatedAt: number;
	/** Highest event id reflected in this snapshot; pass as ?after= to the SSE stream. */
	cursor: number;
	range: MonitorRange;
	issuer: {
		schemaId: SchemaId;
		keyId: string;
		publicKey: string;
		publicKeyFingerprint: string;
		header: string;
		ciphersuite: typeof BBS_CIPHERSUITE;
		sizes: {
			publicKey: 96;
			signature: 80;
			proofBase: 272;
			proofPerHidden: 32;
		};
		attributes: AttributeSpec[];
		policies: Policy[];
		botUsername: string | null;
		botMode: "polling" | "webhook" | "disabled";
		challengeTtlSeconds: number;
		credentialTtlDays: number;
	};
	totals: {
		credentialsIssued: number;
		holders: number;
		challengesCreated: number;
		verified: number;
		expired: number;
		pending: number;
	};
	live: {
		viewers: number;
		uptimeSec: number;
	};
	perf: {
		signMs: Percentiles;
		verifyMs: Percentiles;
	};
	policies: MonitorPolicyStats[];
	disclosure: MonitorDisclosureStats[];
	rejections: Partial<Record<ErrorCode, number>>;
	series: {
		bucketMs: number;
		buckets: SeriesBucket[];
	};
	/** Last 20 challenges (by anonymized ref only, never raw IDs or verifier labels). */
	challenges: ChallengeSummary[];
	/** Last 100 events, newest first. */
	recent: MonitorEvent[];
}

/** Sent on the SSE stream as `event: live` every 10 seconds. */
export interface MonitorLiveTick {
	ts: number;
	viewers: number;
	pending: number;
}

/** Sent on the SSE stream as `event: resync` when the client cursor is expired or too far behind. */
export interface MonitorResync {
	reason: "cursor_expired" | "gap";
}

export async function fetchMonitorSnapshot(
	range: MonitorRange = "1h",
	baseUrl = "",
	signal?: AbortSignal,
): Promise<MonitorSnapshot> {
	const url = `${baseUrl.replace(/\/$/, "")}${MONITOR_ROUTES.snapshot}?range=${encodeURIComponent(range)}`;
	const res = await fetch(url, {
		headers: { Accept: "application/json" },
		cache: "no-store",
		signal,
	});
	if (!res.ok) {
		throw new Error(`Monitor snapshot failed (${res.status})`);
	}
	return (await res.json()) as MonitorSnapshot;
}
