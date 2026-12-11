import {
	ATTRIBUTES,
	type AttributeKey,
	BBS_CIPHERSUITE,
	type ChallengeRef,
	type ChallengeSummary,
	type ErrorCode,
	MONITOR_SSE_EVENTS,
	type MonitorDisclosureStats,
	type MonitorEvent,
	type MonitorEventMap,
	type MonitorEventType,
	type MonitorLiveTick,
	type MonitorPolicyStats,
	type MonitorRange,
	type MonitorResync,
	type MonitorSnapshot,
	type Percentiles,
	POLICIES,
	type PolicyId,
	type SeriesBucket,
} from "@me/protocol";
import type { AppDatabase } from "../db";
import type { ServerConfig } from "../env";
import type { IssuerService } from "../issuer";
import { createChallengeRefHasher } from "./ref";

const EXPIRY_CURSOR_KEY = "monitor_expiry_cursor";
const MAX_GLOBAL_STREAMS = 50;
const MAX_STREAMS_PER_IP = 4;
const MAX_REPLAY_EVENTS = 500;
const SNAPSHOT_CACHE_MS = 2_000;
const HEARTBEAT_MS = 15_000;
const LIVE_TICK_MS = 10_000;
const EXPIRY_SCAN_MS = 15_000;
const PRUNE_INTERVAL_MS = 10 * 60_000;
const RING_SLOTS = 1440; // 24 hours of 1-minute buckets

const textEncoder = new TextEncoder();

interface RingSlot {
	minute: number;
	requests: number;
	errors: number;
}

interface Subscriber {
	id: number;
	ipKey: string;
	controller: ReadableStreamDefaultController<Uint8Array>;
	closed: boolean;
}

function computePercentiles(values: number[]): Percentiles {
	if (values.length === 0) {
		return { count: 0, p50: 0, p95: 0, max: 0 };
	}
	const sorted = [...values].sort((a, b) => a - b);
	const pick = (q: number) => {
		const idx = Math.min(
			sorted.length - 1,
			Math.max(0, Math.ceil(q * sorted.length) - 1),
		);
		const val = sorted[idx] ?? 0;
		return Math.round(val * 100) / 100;
	};
	const last = sorted[sorted.length - 1] ?? 0;
	return {
		count: sorted.length,
		p50: pick(0.5),
		p95: pick(0.95),
		max: Math.round(last * 100) / 100,
	};
}

function parseRow(row: {
	id: number;
	ts: number;
	type: string;
	data: string;
}): MonitorEvent | null {
	try {
		const data = JSON.parse(row.data) as MonitorEventMap[MonitorEventType];
		return {
			id: row.id,
			ts: row.ts,
			type: row.type as MonitorEventType,
			data,
		} as MonitorEvent;
	} catch {
		return null;
	}
}

function formatSseFrameText(
	eventName: string,
	payload: unknown,
	id?: number,
): string {
	const lines: string[] = [];
	if (id !== undefined) lines.push(`id: ${id}`);
	lines.push(`event: ${eventName}`);
	lines.push(`data: ${JSON.stringify(payload)}`);
	return `${lines.join("\n")}\n\n`;
}

function formatSseFrame(
	eventName: string,
	payload: unknown,
	id?: number,
): Uint8Array {
	return textEncoder.encode(formatSseFrameText(eventName, payload, id));
}

export interface MonitorService {
	readonly enabled: boolean;
	refFor(challengeId: string): ChallengeRef;
	emit<K extends MonitorEventType>(
		type: K,
		data: MonitorEventMap[K],
		ts?: number,
	): MonitorEvent | null;
	recordHttpTraffic(isError: boolean, nowMs?: number): void;
	snapshot(range: MonitorRange, nowMs?: number): MonitorSnapshot;
	createStreamResponse(request: Request, ipKey: string): Response;
	scanExpiredChallenges(nowMs?: number): number;
	prune(nowMs?: number): number;
	startBackgroundTasks(): void;
	stop(): void;
}

export function createMonitorService(deps: {
	config: ServerConfig;
	db: AppDatabase;
	issuer: IssuerService;
	getBotUsername: () => string | null;
}): MonitorService {
	const { config, db, issuer, getBotUsername } = deps;
	const enabled = config.monitorMode === "public";
	const startedAtMs = Date.now();
	const refFor = createChallengeRefHasher(db);

	// 24h in-memory per-minute HTTP traffic ring buffer (never persisted, no PII)
	const trafficRing: RingSlot[] = Array.from({ length: RING_SLOTS }, () => ({
		minute: -1,
		requests: 0,
		errors: 0,
	}));

	const subscribers = new Map<number, Subscriber>();
	const streamsByIp = new Map<string, number>();
	let nextSubId = 1;
	let lastErrorLogMs = 0;

	const snapshotCache = new Map<
		MonitorRange,
		{ at: number; value: MonitorSnapshot }
	>();

	let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
	let liveTickTimer: ReturnType<typeof setInterval> | null = null;
	let expiryTimer: ReturnType<typeof setInterval> | null = null;
	let pruneTimer: ReturnType<typeof setInterval> | null = null;

	function logEmitError(err: unknown): void {
		const now = Date.now();
		if (now - lastErrorLogMs > 60_000) {
			lastErrorLogMs = now;
			console.warn(
				"[monitor] Telemetry error:",
				err instanceof Error ? err.message : err,
			);
		}
	}

	function removeSubscriber(sub: Subscriber): void {
		if (sub.closed) return;
		sub.closed = true;
		subscribers.delete(sub.id);
		const prev = streamsByIp.get(sub.ipKey) ?? 0;
		if (prev <= 1) {
			streamsByIp.delete(sub.ipKey);
		} else {
			streamsByIp.set(sub.ipKey, prev - 1);
		}
		try {
			sub.controller.close();
		} catch {
			// Already closed
		}
	}

	function sendToSubscriber(sub: Subscriber, chunk: Uint8Array): void {
		if (sub.closed) return;
		try {
			const desired = sub.controller.desiredSize;
			if (desired !== null && desired <= 0) {
				// Backpressure: disconnect slow viewer; browser reconnects with Last-Event-ID
				removeSubscriber(sub);
				return;
			}
			sub.controller.enqueue(chunk);
		} catch {
			removeSubscriber(sub);
		}
	}

	function broadcast(chunk: Uint8Array): void {
		for (const sub of [...subscribers.values()]) {
			sendToSubscriber(sub, chunk);
		}
	}

	function emit<K extends MonitorEventType>(
		type: K,
		data: MonitorEventMap[K],
		ts = Date.now(),
	): MonitorEvent | null {
		if (!enabled) return null;
		try {
			const id = db.insertMonitorEvent(ts, type, JSON.stringify(data));
			const event = { id, ts, type, data } as MonitorEvent;
			snapshotCache.clear();
			if (subscribers.size > 0) {
				broadcast(formatSseFrame(MONITOR_SSE_EVENTS.event, event, id));
			}
			return event;
		} catch (err) {
			logEmitError(err);
			return null;
		}
	}

	function recordHttpTraffic(isError: boolean, nowMs = Date.now()): void {
		if (!enabled) return;
		const minute = Math.floor(nowMs / 60_000);
		const slot = trafficRing[minute % RING_SLOTS];
		if (!slot) return;
		if (slot.minute !== minute) {
			slot.minute = minute;
			slot.requests = 0;
			slot.errors = 0;
		}
		slot.requests += 1;
		if (isError) {
			slot.errors += 1;
		}
	}

	function buildSnapshot(range: MonitorRange, nowMs: number): MonitorSnapshot {
		const bucketMs = range === "24h" ? 15 * 60_000 : 60_000;
		const bucketCount = range === "24h" ? 96 : 60;
		const alignedEnd = Math.floor(nowMs / bucketMs) * bucketMs + bucketMs;
		const windowStart = alignedEnd - bucketCount * bucketMs;

		const totals = db.getMonitorTotals(nowMs);
		const cursor = db.getMonitorMaxEventId();
		const windowRows = db.getMonitorEventsSince(windowStart);
		const recentRows = db.getRecentMonitorEvents(100);
		const challengeRows = db.getRecentChallengeRowsForMonitor(20);

		const buckets: SeriesBucket[] = Array.from(
			{ length: bucketCount },
			(_, i) => ({
				t: windowStart + i * bucketMs,
				issued: 0,
				challenges: 0,
				verified: 0,
				rejected: 0,
				expired: 0,
				requests: 0,
				errors: 0,
			}),
		);

		// Populate HTTP request/error counts from in-memory ring buffer
		const startMin = Math.floor(windowStart / 60_000);
		const endMin = Math.floor(nowMs / 60_000);
		for (const slot of trafficRing) {
			if (slot.minute < startMin || slot.minute > endMin) continue;
			const slotTs = slot.minute * 60_000;
			const idx = Math.floor((slotTs - windowStart) / bucketMs);
			const bucket = buckets[idx];
			if (bucket) {
				bucket.requests += slot.requests;
				bucket.errors += slot.errors;
			}
		}

		const policyMap = new Map<PolicyId, MonitorPolicyStats>(
			POLICIES.map((p) => [
				p.id,
				{ policyId: p.id, created: 0, verified: 0, rejected: 0, expired: 0 },
			]),
		);

		const disclosureMap = new Map<AttributeKey, MonitorDisclosureStats>(
			ATTRIBUTES.map((a) => [a.key, { key: a.key, disclosed: 0, hidden: 0 }]),
		);

		const rejections: Partial<Record<ErrorCode, number>> = {};
		const signSamples: number[] = [];
		const verifySamples: number[] = [];

		for (const row of windowRows) {
			const ev = parseRow(row);
			if (!ev) continue;
			const idx = Math.floor((ev.ts - windowStart) / bucketMs);
			const bucket =
				idx >= 0 && idx < buckets.length ? buckets[idx] : undefined;

			switch (ev.type) {
				case "credential.issued":
					if (bucket) bucket.issued += 1;
					signSamples.push(ev.data.signMs);
					break;
				case "challenge.created": {
					if (bucket) bucket.challenges += 1;
					const ps = policyMap.get(ev.data.policyId);
					if (ps) ps.created += 1;
					break;
				}
				case "presentation.verified": {
					if (bucket) bucket.verified += 1;
					verifySamples.push(ev.data.verifyMs);
					const ps = policyMap.get(ev.data.policyId);
					if (ps) ps.verified += 1;
					for (const key of ev.data.disclosedKeys) {
						const ds = disclosureMap.get(key);
						if (ds) ds.disclosed += 1;
					}
					for (const key of ev.data.hiddenKeys) {
						const ds = disclosureMap.get(key);
						if (ds) ds.hidden += 1;
					}
					break;
				}
				case "presentation.rejected": {
					if (bucket) bucket.rejected += 1;
					if (ev.data.policyId) {
						const ps = policyMap.get(ev.data.policyId);
						if (ps) ps.rejected += 1;
					}
					rejections[ev.data.code] = (rejections[ev.data.code] ?? 0) + 1;
					if (ev.data.verifyMs !== null) {
						verifySamples.push(ev.data.verifyMs);
					}
					break;
				}
				case "challenge.expired": {
					if (bucket) bucket.expired += 1;
					const ps = policyMap.get(ev.data.policyId);
					if (ps) ps.expired += 1;
					break;
				}
				default:
					break;
			}
		}

		const challenges: ChallengeSummary[] = challengeRows.map((row) => ({
			ref: refFor(row.id),
			policyId: row.policy_id,
			status:
				row.status === "verified"
					? "verified"
					: nowMs > row.expires_at
						? "expired"
						: "pending",
			attempts: row.attempts,
			createdAt: row.created_at,
			expiresAt: row.expires_at,
			verifiedAt: row.verified_at,
		}));

		const recent: MonitorEvent[] = [];
		for (const row of recentRows) {
			const ev = parseRow(row);
			if (ev) recent.push(ev);
		}

		const issuerInfo = issuer.getIssuerInfo();

		return {
			v: 1,
			generatedAt: nowMs,
			cursor,
			range,
			issuer: {
				schemaId: issuerInfo.schemaId,
				keyId: issuerInfo.keyId,
				publicKey: issuerInfo.publicKey,
				publicKeyFingerprint: issuerInfo.publicKeyFingerprint,
				header: issuerInfo.header,
				ciphersuite: BBS_CIPHERSUITE,
				sizes: {
					publicKey: 96,
					signature: 80,
					proofBase: 272,
					proofPerHidden: 32,
				},
				attributes: [...ATTRIBUTES],
				policies: [...POLICIES],
				botUsername: getBotUsername(),
				botMode: config.botMode,
				challengeTtlSeconds: config.challengeTtlSeconds,
				credentialTtlDays: config.credentialTtlDays,
			},
			totals,
			live: {
				viewers: subscribers.size,
				uptimeSec: Math.max(0, Math.floor((nowMs - startedAtMs) / 1000)),
			},
			perf: {
				signMs: computePercentiles(signSamples),
				verifyMs: computePercentiles(verifySamples),
			},
			policies: [...policyMap.values()],
			disclosure: [...disclosureMap.values()],
			rejections,
			series: {
				bucketMs,
				buckets,
			},
			challenges,
			recent,
		};
	}

	function snapshot(range: MonitorRange, nowMs = Date.now()): MonitorSnapshot {
		const cached = snapshotCache.get(range);
		if (cached && nowMs - cached.at < SNAPSHOT_CACHE_MS) {
			return cached.value;
		}
		const value = buildSnapshot(range, nowMs);
		snapshotCache.set(range, { at: nowMs, value });
		return value;
	}

	function parseAfterCursor(request: Request): number | null {
		// Last-Event-ID takes precedence on browser reconnects
		const lastEventId = request.headers.get("last-event-id")?.trim();
		const url = new URL(request.url);
		const raw = lastEventId || url.searchParams.get("after")?.trim() || null;
		if (!raw) return null;
		if (!/^\d+$/.test(raw)) return null;
		const parsed = Number(raw);
		return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
	}

	function createStreamResponse(request: Request, ipKey: string): Response {
		if (!enabled) {
			return Response.json(
				{ error: { code: "NOT_FOUND", message: "Monitor is disabled" } },
				{ status: 404 },
			);
		}

		const ipCount = streamsByIp.get(ipKey) ?? 0;
		if (
			subscribers.size >= MAX_GLOBAL_STREAMS ||
			ipCount >= MAX_STREAMS_PER_IP
		) {
			return new Response(
				JSON.stringify({
					error: {
						code: "RATE_LIMITED",
						message: "Too many active monitor streams",
					},
				}),
				{
					status: 503,
					headers: {
						"Content-Type": "application/json",
						"Retry-After": "10",
					},
				},
			);
		}

		const afterId = parseAfterCursor(request);
		const subId = nextSubId++;
		let sub: Subscriber | null = null;

		const stream = new ReadableStream<Uint8Array>(
			{
				start(controller) {
					sub = { id: subId, ipKey, controller, closed: false };
					subscribers.set(subId, sub);
					streamsByIp.set(ipKey, (streamsByIp.get(ipKey) ?? 0) + 1);

					// Build retry + replay as a single bounded chunk so large replays (up to 500 events)
					// never trip the 64-chunk live backpressure highWaterMark before the consumer reads.
					const initialFrames: string[] = ["retry: 3000\n\n"];
					if (afterId !== null) {
						const minId = db.getMonitorMinEventId();
						const maxId = db.getMonitorMaxEventId();
						if (
							(minId !== null && afterId > 0 && afterId < minId - 1) ||
							afterId > maxId
						) {
							const resync: MonitorResync = { reason: "cursor_expired" };
							initialFrames.push(
								formatSseFrameText(MONITOR_SSE_EVENTS.resync, resync),
							);
						} else {
							const missed = db.getMonitorEventsAfter(
								afterId,
								MAX_REPLAY_EVENTS + 1,
							);
							if (missed.length > MAX_REPLAY_EVENTS) {
								const resync: MonitorResync = { reason: "gap" };
								initialFrames.push(
									formatSseFrameText(MONITOR_SSE_EVENTS.resync, resync),
								);
							} else {
								for (const row of missed) {
									const ev = parseRow(row);
									if (ev) {
										initialFrames.push(
											formatSseFrameText(MONITOR_SSE_EVENTS.event, ev, ev.id),
										);
									}
								}
							}
						}
					}
					controller.enqueue(textEncoder.encode(initialFrames.join("")));

					const onAbort = () => {
						if (sub) removeSubscriber(sub);
					};
					request.signal.addEventListener("abort", onAbort, { once: true });
				},
				cancel() {
					if (sub) removeSubscriber(sub);
				},
			},
			{ highWaterMark: 64 },
		);

		return new Response(stream, {
			status: 200,
			headers: {
				"Content-Type": "text/event-stream; charset=utf-8",
				"Cache-Control": "no-cache, no-transform",
				Connection: "keep-alive",
				"X-Accel-Buffering": "no",
			},
		});
	}

	function scanExpiredChallenges(nowMs = Date.now()): number {
		if (!enabled) return 0;
		try {
			const rawCursor = db.getKv(EXPIRY_CURSOR_KEY);
			if (!rawCursor) {
				db.setKv(EXPIRY_CURSOR_KEY, String(nowMs));
				return 0;
			}
			const lastMs = Number(rawCursor);
			if (!Number.isFinite(lastMs)) {
				db.setKv(EXPIRY_CURSOR_KEY, String(nowMs));
				return 0;
			}
			// Cap lookback to 24h so waking up after long downtime doesn't flood expired backdated rows
			const effectiveLastMs = Math.max(lastMs, nowMs - 24 * 60 * 60_000);
			const expired = db.getNewlyExpiredChallenges(effectiveLastMs, nowMs);
			let emitted = 0;
			for (const row of expired) {
				const ev = emit(
					"challenge.expired",
					{
						ref: refFor(row.id),
						policyId: row.policy_id,
						attempts: row.attempts,
					},
					row.expires_at,
				);
				if (!ev) {
					// Stop advancing cursor if persistence failed so remaining expiries can be retried
					return emitted;
				}
				emitted += 1;
				db.setKv(EXPIRY_CURSOR_KEY, String(row.expires_at));
			}
			db.setKv(EXPIRY_CURSOR_KEY, String(nowMs));
			return emitted;
		} catch (err) {
			logEmitError(err);
			return 0;
		}
	}

	function prune(nowMs = Date.now()): number {
		if (!enabled) return 0;
		try {
			const cutoffMs = nowMs - config.monitorRetentionHours * 60 * 60_000;
			const deleted = db.pruneMonitorEvents(cutoffMs, config.monitorMaxEvents);
			if (deleted > 0) {
				snapshotCache.clear();
			}
			return deleted;
		} catch (err) {
			logEmitError(err);
			return 0;
		}
	}

	function startBackgroundTasks(): void {
		if (!enabled) return;
		prune();
		scanExpiredChallenges();

		heartbeatTimer = setInterval(() => {
			if (subscribers.size > 0) {
				broadcast(textEncoder.encode(": ping\n\n"));
			}
		}, HEARTBEAT_MS);

		liveTickTimer = setInterval(() => {
			if (subscribers.size > 0) {
				const totals = db.getMonitorTotals(Date.now());
				const tick: MonitorLiveTick = {
					ts: Date.now(),
					viewers: subscribers.size,
					pending: totals.pending,
				};
				broadcast(formatSseFrame(MONITOR_SSE_EVENTS.live, tick));
			}
		}, LIVE_TICK_MS);

		expiryTimer = setInterval(() => {
			scanExpiredChallenges();
		}, EXPIRY_SCAN_MS);

		pruneTimer = setInterval(() => {
			prune();
		}, PRUNE_INTERVAL_MS);
	}

	function stop(): void {
		if (heartbeatTimer) clearInterval(heartbeatTimer);
		if (liveTickTimer) clearInterval(liveTickTimer);
		if (expiryTimer) clearInterval(expiryTimer);
		if (pruneTimer) clearInterval(pruneTimer);
		heartbeatTimer = null;
		liveTickTimer = null;
		expiryTimer = null;
		pruneTimer = null;
		for (const sub of [...subscribers.values()]) {
			removeSubscriber(sub);
		}
	}

	return {
		enabled,
		refFor,
		emit,
		recordHttpTraffic,
		snapshot,
		createStreamResponse,
		scanExpiredChallenges,
		prune,
		startBackgroundTasks,
		stop,
	};
}
