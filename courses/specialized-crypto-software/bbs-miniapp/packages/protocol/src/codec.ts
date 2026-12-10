import type { B64u, Challenge, Presentation } from "./api";
import {
	ATTRIBUTES,
	type AttributeKey,
	POLICY_BY_ID,
	type PolicyId,
	SCHEMA_ID,
	type SchemaId,
} from "./schema";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/** Maximum UTF-8 byte length allowed for QR payloads. */
export const QR_MAX_BYTES = 1536;

export function utf8ToBytes(value: string): Uint8Array {
	return textEncoder.encode(value);
}

export function bytesToUtf8(bytes: Uint8Array): string {
	return textDecoder.decode(bytes);
}

/**
 * RFC 4648 base64url without padding, works identically in Bun and browsers.
 */
export function toBase64Url(bytes: Uint8Array): B64u {
	let binary = "";
	for (let i = 0; i < bytes.length; i++) {
		binary += String.fromCharCode(bytes[i]!);
	}
	return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

const B64U_RE = /^[A-Za-z0-9_-]*$/;

export function fromBase64Url(value: string): Uint8Array {
	if (typeof value !== "string" || !B64U_RE.test(value) || value.length % 4 === 1) {
		throw new RangeError("Invalid base64url string");
	}
	const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
	const binary = atob(padded);
	const out = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		out[i] = binary.charCodeAt(i);
	}
	return out;
}

export function bytesToHex(bytes: Uint8Array): string {
	let hex = "";
	for (let i = 0; i < bytes.length; i++) {
		hex += bytes[i]!.toString(16).padStart(2, "0");
	}
	return hex;
}

/**
 * Canonical encoding of a single credential attribute message.
 * Binds schema, index, attribute key, and NFC-normalized value so values
 * cannot be swapped across attribute positions.
 */
export function encodeMessage(index: number, key: AttributeKey, value: string): Uint8Array {
	const spec = ATTRIBUTES[index];
	if (!spec || spec.key !== key) {
		throw new RangeError(`Attribute index ${index} does not match key "${key}"`);
	}
	return utf8ToBytes(JSON.stringify(["bbs-pass/msg/v1", SCHEMA_ID, index, key, value.normalize("NFC")]));
}

export function encodeAllMessages(values: Readonly<Record<AttributeKey, string>>): Uint8Array[] {
	return ATTRIBUTES.map((spec) => encodeMessage(spec.index, spec.key, values[spec.key]));
}

/**
 * Canonical BBS signature header binding schema and issuer key ID.
 */
export function encodeCredentialHeader(schemaId: SchemaId, keyId: string): Uint8Array {
	return utf8ToBytes(JSON.stringify(["bbs-pass/hdr/v1", schemaId, keyId]));
}

/**
 * Canonical BBS presentation header (`ph`) binding challenge ID, verifier audience,
 * fresh 32-byte nonce, expiry timestamp, and policy ID.
 */
export function encodePresentationHeader(challenge: {
	id: string;
	audience: string;
	nonce: B64u;
	expiresAt: string;
	policyId: PolicyId;
}): Uint8Array {
	return utf8ToBytes(
		JSON.stringify([
			"bbs-pass/ph/v1",
			challenge.id,
			challenge.audience,
			challenge.nonce,
			challenge.expiresAt,
			challenge.policyId,
		]),
	);
}

/**
 * Online challenge QR / deep link.
 * Prefers `https://t.me/<bot>/<app>?startapp=v_<id>` when configured,
 * falling back to a compact `bbs1.l.<id>` token for local/dev mode.
 */
export function encodeOnlineChallengeLink(
	challengeId: string,
	botUsername: string | null,
	miniAppShortName: string | null,
): string {
	if (botUsername && miniAppShortName) {
		return `https://t.me/${botUsername}/${miniAppShortName}?startapp=v_${challengeId}`;
	}
	if (botUsername) {
		return `https://t.me/${botUsername}?start=v_${challengeId}`;
	}
	return `bbs1.l.${challengeId}`;
}

interface CompactOfflineChallenge {
	id: string;
	n: B64u;
	a: string;
	p: PolicyId;
	k: string;
	c: string;
	e: string;
	l?: string;
}

interface CompactOfflinePresentation {
	c: string;
	k: string;
	d: [number, string][];
	p: B64u;
}

export function encodeOfflineChallengeQr(challenge: Challenge): string {
	const compact: CompactOfflineChallenge = {
		id: challenge.id,
		n: challenge.nonce,
		a: challenge.audience,
		p: challenge.policyId,
		k: challenge.keyId,
		c: challenge.createdAt,
		e: challenge.expiresAt,
		...(challenge.verifierLabel ? { l: challenge.verifierLabel } : {}),
	};
	const payload = `bbs1.c.${toBase64Url(utf8ToBytes(JSON.stringify(compact)))}`;
	if (utf8ToBytes(payload).length > QR_MAX_BYTES) {
		throw new RangeError(`Offline challenge QR exceeds ${QR_MAX_BYTES} bytes`);
	}
	return payload;
}

export function encodeOfflinePresentationQr(presentation: Presentation): string {
	const compact: CompactOfflinePresentation = {
		c: presentation.challengeId,
		k: presentation.keyId,
		d: presentation.disclosed.map((entry) => [entry.index, entry.value]),
		p: presentation.proof,
	};
	const payload = `bbs1.p.${toBase64Url(utf8ToBytes(JSON.stringify(compact)))}`;
	if (utf8ToBytes(payload).length > QR_MAX_BYTES) {
		throw new RangeError(`Offline presentation QR exceeds ${QR_MAX_BYTES} bytes`);
	}
	return payload;
}

export type DecodedQr =
	| { kind: "challenge-link"; challengeId: string }
	| { kind: "offline-challenge"; challenge: Challenge }
	| { kind: "offline-presentation"; presentation: Presentation };

const CHALLENGE_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

export function extractChallengeIdFromStartParam(startParam: string): string | null {
	const trimmed = startParam.trim();
	if (!trimmed.startsWith("v_")) return null;
	const id = trimmed.slice(2);
	return CHALLENGE_ID_RE.test(id) ? id : null;
}

export function decodeQr(rawText: string): DecodedQr | null {
	const text = rawText.trim();
	if (!text || utf8ToBytes(text).length > QR_MAX_BYTES) {
		return null;
	}

	// 1. Compact online link: bbs1.l.<challengeId>
	if (text.startsWith("bbs1.l.")) {
		const id = text.slice("bbs1.l.".length);
		return CHALLENGE_ID_RE.test(id) ? { kind: "challenge-link", challengeId: id } : null;
	}

	// 2. Direct start param: v_<challengeId>
	if (text.startsWith("v_")) {
		const id = extractChallengeIdFromStartParam(text);
		return id ? { kind: "challenge-link", challengeId: id } : null;
	}

	// 3. Telegram deep link: https://t.me/<bot>[/<app>]?startapp=v_<id> or ?start=v_<id>
	if (text.startsWith("https://t.me/") || text.startsWith("http://t.me/")) {
		try {
			const url = new URL(text);
			const param = url.searchParams.get("startapp") ?? url.searchParams.get("start");
			if (!param) return null;
			const id = extractChallengeIdFromStartParam(param);
			return id ? { kind: "challenge-link", challengeId: id } : null;
		} catch {
			return null;
		}
	}

	// 4. Offline challenge: bbs1.c.<b64u>
	if (text.startsWith("bbs1.c.")) {
		try {
			const parsed = JSON.parse(bytesToUtf8(fromBase64Url(text.slice("bbs1.c.".length)))) as Partial<CompactOfflineChallenge>;
			if (
				typeof parsed.id !== "string" ||
				!CHALLENGE_ID_RE.test(parsed.id) ||
				typeof parsed.n !== "string" ||
				typeof parsed.a !== "string" ||
				typeof parsed.p !== "string" ||
				typeof parsed.k !== "string" ||
				typeof parsed.c !== "string" ||
				typeof parsed.e !== "string"
			) {
				return null;
			}
			if (!Object.hasOwn(POLICY_BY_ID, parsed.p)) return null;
			const policy = POLICY_BY_ID[parsed.p as PolicyId];
			if (fromBase64Url(parsed.n).length !== 32) return null;
			if (Number.isNaN(Date.parse(parsed.c)) || Number.isNaN(Date.parse(parsed.e))) return null;
			return {
				kind: "offline-challenge",
				challenge: {
					id: parsed.id,
					nonce: parsed.n,
					audience: parsed.a,
					policyId: policy.id,
					required: [...policy.required],
					optional: [...policy.optional],
					keyId: parsed.k,
					createdAt: parsed.c,
					expiresAt: parsed.e,
					...(typeof parsed.l === "string" ? { verifierLabel: parsed.l } : {}),
				},
			};
		} catch {
			return null;
		}
	}

	// 5. Offline presentation: bbs1.p.<b64u>
	if (text.startsWith("bbs1.p.")) {
		try {
			const parsed = JSON.parse(bytesToUtf8(fromBase64Url(text.slice("bbs1.p.".length)))) as Partial<CompactOfflinePresentation>;
			if (
				typeof parsed.c !== "string" ||
				!CHALLENGE_ID_RE.test(parsed.c) ||
				typeof parsed.k !== "string" ||
				typeof parsed.p !== "string" ||
				!Array.isArray(parsed.d)
			) {
				return null;
			}
			const disclosed: { index: number; value: string }[] = [];
			for (const entry of parsed.d) {
				if (!Array.isArray(entry) || entry.length !== 2) return null;
				const [idx, val] = entry;
				if (typeof idx !== "number" || !Number.isInteger(idx) || typeof val !== "string") {
					return null;
				}
				disclosed.push({ index: idx, value: val });
			}
			return {
				kind: "offline-presentation",
				presentation: {
					v: 1,
					challengeId: parsed.c,
					keyId: parsed.k,
					disclosed,
					proof: parsed.p,
				},
			};
		} catch {
			return null;
		}
	}

	return null;
}

export type LaunchRoute =
	| { screen: "wallet" }
	| { screen: "present"; challengeId: string }
	| { screen: "verify"; challengeId: string };

/**
 * Parses both `window.location.search` and `Telegram.WebApp.initDataUnsafe.start_param`
 * into an initial Mini App route.
 */
export function parseLaunchParams(search: string, startParam?: string | null): LaunchRoute {
	const params = new URLSearchParams(search);
	const mode = params.get("mode");
	const challengeParam = params.get("c");
	if (mode === "verify" && challengeParam && CHALLENGE_ID_RE.test(challengeParam)) {
		return { screen: "verify", challengeId: challengeParam };
	}

	const rawStart = startParam ?? params.get("startapp") ?? "";
	const challengeId = extractChallengeIdFromStartParam(rawStart);
	if (challengeId) {
		return { screen: "present", challengeId };
	}

	return { screen: "wallet" };
}
