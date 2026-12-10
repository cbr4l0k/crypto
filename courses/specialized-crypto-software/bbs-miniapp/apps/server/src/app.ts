import { randomBytes, timingSafeEqual } from "node:crypto";
import {
	type ApiErrorBody,
	type CreateChallengeResponse,
	type DevInitDataResponse,
	encodeOnlineChallengeLink,
	type ErrorCode,
	type GetChallengeResponse,
	type IssueCredentialResponse,
	parseCreateChallengeRequest,
	parseDevInitDataRequest,
	parseIssueCredentialRequest,
	parsePresentation,
	type SubmitPresentationResponse,
	toBase64Url,
	verifyPresentation,
} from "@me/protocol";
import { extractTmaAuthHeader, mintTelegramInitData, verifyTelegramInitData } from "./auth";
import { createBotHandlers } from "./bot/handlers";
import { createTelegramClient, type TelegramClient, type TgUpdate } from "./bot/telegram";
import { AppDatabase } from "./db";
import type { ServerConfig } from "./env";
import { IssuerService } from "./issuer";

const MAX_BODY_BYTES = 64 * 1024;

class RateLimiter {
	private readonly hits = new Map<string, number[]>();
	private lastSweep = 0;

	allow(key: string, maxRequests: number, windowMs: number, now = Date.now()): boolean {
		// Periodic sweep to keep memory bounded
		if (now - this.lastSweep > windowMs) {
			this.lastSweep = now;
			for (const [k, timestamps] of this.hits) {
				const fresh = timestamps.filter((t) => t > now - windowMs);
				if (fresh.length === 0) {
					this.hits.delete(k);
				} else {
					this.hits.set(k, fresh);
				}
			}
		}
		const cutoff = now - windowMs;
		const list = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
		if (list.length >= maxRequests) {
			this.hits.set(key, list);
			return false;
		}
		list.push(now);
		this.hits.set(key, list);
		return true;
	}
}

function jsonResponse<T>(data: T, status = 200): Response {
	return Response.json(data, { status });
}

function errorResponse(status: number, code: ErrorCode, message: string): Response {
	const body: ApiErrorBody = { error: { code, message } };
	return Response.json(body, { status });
}

async function readJsonBody(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
	const contentLength = request.headers.get("content-length");
	if (contentLength && Number(contentLength) > MAX_BODY_BYTES) {
		return { ok: false, response: errorResponse(413, "BAD_REQUEST", "Request body too large") };
	}
	try {
		const buf = await request.arrayBuffer();
		if (buf.byteLength > MAX_BODY_BYTES) {
			return { ok: false, response: errorResponse(413, "BAD_REQUEST", "Request body too large") };
		}
		if (buf.byteLength === 0) {
			return { ok: true, value: {} };
		}
		const text = new TextDecoder().decode(buf);
		return { ok: true, value: JSON.parse(text) };
	} catch {
		return { ok: false, response: errorResponse(400, "BAD_REQUEST", "Invalid JSON body") };
	}
}

function clientIp(request: Request, trustProxy: boolean, remoteIp?: string | null): string {
	if (trustProxy) {
		const forwarded =
			request.headers.get("cf-connecting-ip") ??
			request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
		if (forwarded) return forwarded;
	}
	return remoteIp ?? "local";
}

function safeDecodeParam(raw: string): string | null {
	try {
		return decodeURIComponent(raw);
	} catch {
		return null;
	}
}

function secureCompare(a: string, b: string): boolean {
	const bufA = Buffer.from(a);
	const bufB = Buffer.from(b);
	return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

export interface AppContext {
	config: ServerConfig;
	db: AppDatabase;
	issuer: IssuerService;
	telegram: TelegramClient;
	botHandlers: ReturnType<typeof createBotHandlers>;
	setBotUsername: (username: string) => void;
	handleApiRequest: (request: Request, remoteIp?: string | null) => Promise<Response>;
}

export function createAppContext(
	config: ServerConfig,
	overrides?: { db?: AppDatabase; telegram?: TelegramClient },
): AppContext {
	const db = overrides?.db ?? new AppDatabase(config.dbPath);
	const issuer = new IssuerService(config);
	const telegram = overrides?.telegram ?? createTelegramClient(config.botToken);
	const limiter = new RateLimiter();

	let resolvedBotUsername: string | null = config.botUsername;
	const getBotUsername = () => resolvedBotUsername;
	const setBotUsername = (username: string) => {
		resolvedBotUsername = username.replace(/^@/, "");
	};

	const botHandlers = createBotHandlers({
		config,
		db,
		issuer,
		telegram,
		getBotUsername,
	});

	function authenticate(request: Request) {
		const raw = extractTmaAuthHeader(request);
		if (!raw) {
			return { ok: false as const, response: errorResponse(401, "UNAUTHORIZED", "Missing Authorization: tma <initData>") };
		}
		const verified = verifyTelegramInitData(raw, config.botToken);
		if (!verified.ok) {
			return { ok: false as const, response: errorResponse(401, verified.code, verified.message) };
		}
		return { ok: true as const, data: verified.data };
	}

	async function handleApiRequest(request: Request, remoteIp?: string | null): Promise<Response> {
		try {
			return await routeApiRequest(request, remoteIp);
		} catch (err) {
			console.error("[api] Unhandled error:", err);
			return errorResponse(500, "INTERNAL_ERROR", "Internal server error");
		}
	}

	async function routeApiRequest(request: Request, remoteIp?: string | null): Promise<Response> {
		const url = new URL(request.url);
		const path = url.pathname;
		const method = request.method.toUpperCase();
		const ip = clientIp(request, config.trustProxy, remoteIp);

		// GET /api/issuer
		if (method === "GET" && path === "/api/issuer") {
			const info = issuer.getIssuerInfo();
			return jsonResponse({
				...info,
				botUsername: getBotUsername(),
			});
		}

		// POST /api/dev/init-data (dev only)
		if (method === "POST" && path === "/api/dev/init-data") {
			if (!config.devAuth) {
				return errorResponse(404, "NOT_FOUND", "Not found");
			}
			const parsedBody = await readJsonBody(request);
			if (!parsedBody.ok) return parsedBody.response;
			const reqData = parseDevInitDataRequest(parsedBody.value);
			if (!reqData) {
				return errorResponse(400, "BAD_REQUEST", "Invalid dev user payload");
			}
			const initData = mintTelegramInitData(reqData.user, config.botToken);
			const body: DevInitDataResponse = { initData };
			return jsonResponse(body);
		}

		// POST /api/credentials (authenticated)
		if (method === "POST" && path === "/api/credentials") {
			if (!limiter.allow(`issue:${ip}`, 30, 60_000)) {
				return errorResponse(429, "RATE_LIMITED", "Too many issuance requests");
			}
			const auth = authenticate(request);
			if (!auth.ok) return auth.response;

			const parsedBody = await readJsonBody(request);
			if (!parsedBody.ok) return parsedBody.response;
			const reqData = parseIssueCredentialRequest(parsedBody.value);
			if (!reqData) {
				return errorResponse(400, "BAD_REQUEST", "Expected { ageOver18: boolean }");
			}

			const userRow = db.upsertUser(auth.data.user);
			const now = new Date();
			const { issuanceId, credential, validUntil } = issuer.issueCredential(
				auth.data.user,
				userRow.tier,
				reqData.ageOver18,
				now,
			);
			db.recordIssuance({
				id: issuanceId,
				tgId: userRow.tg_id,
				keyId: issuer.keyId,
				issuedAt: Math.floor(now.getTime() / 1000),
				validUntil,
			});

			const response: IssueCredentialResponse = {
				credential,
				issuer: { ...issuer.getIssuerInfo(), botUsername: getBotUsername() },
			};
			return jsonResponse(response);
		}

		// POST /api/challenges (authenticated)
		if (method === "POST" && path === "/api/challenges") {
			if (!limiter.allow(`challenge:${ip}`, 60, 60_000)) {
				return errorResponse(429, "RATE_LIMITED", "Too many challenge requests");
			}
			const auth = authenticate(request);
			if (!auth.ok) return auth.response;

			const parsedBody = await readJsonBody(request);
			if (!parsedBody.ok) return parsedBody.response;
			const reqData = parseCreateChallengeRequest(parsedBody.value);
			if (!reqData) {
				return errorResponse(400, "BAD_REQUEST", "Invalid policyId");
			}

			db.upsertUser(auth.data.user);
			const nowMs = Date.now();
			const id = toBase64Url(randomBytes(12));
			const nonce = toBase64Url(randomBytes(32));
			const botUser = getBotUsername();
			const audience = botUser ? `tg:${botUser}:v:${auth.data.user.id}` : `bbs-pass:v:${auth.data.user.id}`;
			const verifierLabel = auth.data.user.username
				? `@${auth.data.user.username}`
				: auth.data.user.first_name;

			const record = db.createChallenge({
				id,
				nonce,
				audience,
				verifierTgId: auth.data.user.id,
				verifierLabel,
				policyId: reqData.policyId,
				keyId: issuer.keyId,
				createdAtMs: nowMs,
				expiresAtMs: nowMs + config.challengeTtlSeconds * 1000,
			});

			const deepLink = encodeOnlineChallengeLink(id, botUser, config.miniAppShortName);
			const body: CreateChallengeResponse = {
				challenge: record.challenge,
				deepLink,
				qrPayload: deepLink,
			};
			return jsonResponse(body);
		}

		// GET /api/challenges/:id (optional auth; result visible ONLY to owning verifier)
		const challengeMatch = path.match(/^\/api\/challenges\/([^/]+)$/);
		if (method === "GET" && challengeMatch) {
			const id = safeDecodeParam(challengeMatch[1]!);
			if (!id) {
				return errorResponse(400, "BAD_REQUEST", "Invalid challenge ID encoding");
			}
			const record = db.getChallenge(id);
			if (!record) {
				return errorResponse(404, "NOT_FOUND", "Challenge not found");
			}

			let isOwner = false;
			const rawAuth = extractTmaAuthHeader(request);
			if (rawAuth) {
				const verified = verifyTelegramInitData(rawAuth, config.botToken);
				if (verified.ok && verified.data.user.id === record.verifierTgId) {
					isOwner = true;
				}
			}

			const body: GetChallengeResponse = {
				challenge: record.challenge,
				status: record.status,
				...(isOwner && record.result ? { result: record.result } : {}),
			};
			return jsonResponse(body);
		}

		// POST /api/challenges/:id/presentations (ANONYMOUS — intentionally ignores Authorization)
		const presMatch = path.match(/^\/api\/challenges\/([^/]+)\/presentations$/);
		if (method === "POST" && presMatch) {
			const id = safeDecodeParam(presMatch[1]!);
			if (!id) {
				return errorResponse(400, "BAD_REQUEST", "Invalid challenge ID encoding");
			}
			// Rate-limit per requester IP per challenge so a third party cannot permanently lock a shared challenge
			if (!limiter.allow(`present:${ip}:${id}`, 10, 60_000) || !limiter.allow(`present:${ip}`, 30, 60_000)) {
				return errorResponse(429, "RATE_LIMITED", "Too many presentation attempts");
			}
			const record = db.getChallenge(id);
			if (!record) {
				return errorResponse(404, "NOT_FOUND", "Challenge not found");
			}
			if (record.status === "verified") {
				return errorResponse(409, "CHALLENGE_CONSUMED", "Challenge has already been verified");
			}
			if (record.status === "expired") {
				return errorResponse(410, "CHALLENGE_EXPIRED", "Challenge has expired");
			}

			const parsedBody = await readJsonBody(request);
			if (!parsedBody.ok) return parsedBody.response;
			const presentation = parsePresentation(parsedBody.value);
			if (!presentation) {
				return errorResponse(400, "BAD_REQUEST", "Invalid presentation payload");
			}
			if (presentation.challengeId !== id) {
				return errorResponse(400, "BAD_REQUEST", "Presentation challengeId does not match URL");
			}

			const now = new Date();
			const issuerInfo = { ...issuer.getIssuerInfo(), botUsername: getBotUsername() };
			const outcome = verifyPresentation(issuerInfo, record.challenge, presentation, now);
			if (!outcome.ok) {
				db.incrementChallengeAttempts(id);
				const status =
					outcome.code === "CHALLENGE_EXPIRED"
						? 410
						: outcome.code === "BAD_REQUEST"
							? 400
							: 422;
				return errorResponse(status, outcome.code, outcome.message);
			}

			// Atomic single-use nonce consumption
			const consumed = db.consumeChallenge(id, outcome.result, now.getTime());
			if (!consumed) {
				return errorResponse(409, "CHALLENGE_CONSUMED", "Challenge was already consumed or expired");
			}

			// Fire-and-forget Telegram notification to the verifier
			void botHandlers.notifyVerifier(record.verifierTgId, record.challenge.policyId, outcome.result);

			const body: SubmitPresentationResponse = {
				ok: true,
				verifiedAt: outcome.result.verifiedAt,
				result: outcome.result,
			};
			return jsonResponse(body);
		}

		// POST /api/telegram/webhook (webhook mode only)
		if (method === "POST" && path === "/api/telegram/webhook") {
			if (config.botMode !== "webhook" || !config.webhookSecret) {
				return errorResponse(404, "NOT_FOUND", "Webhook mode is not enabled");
			}
			const providedSecret = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
			if (!secureCompare(providedSecret, config.webhookSecret)) {
				return errorResponse(401, "UNAUTHORIZED", "Invalid webhook secret token");
			}
			const parsedBody = await readJsonBody(request);
			if (!parsedBody.ok) return parsedBody.response;
			const update = parsedBody.value as TgUpdate;
			if (typeof update?.update_id !== "number") {
				return errorResponse(400, "BAD_REQUEST", "Invalid Telegram update");
			}
			await botHandlers.handleUpdate(update);
			return jsonResponse({ ok: true });
		}

		return errorResponse(404, "NOT_FOUND", "Endpoint not found");
	}

	return {
		config,
		db,
		issuer,
		telegram,
		botHandlers,
		setBotUsername,
		handleApiRequest,
	};
}
