import { proofGen, proofVerify, type RandomScalarsFn, verify } from "@me/bbs";
import type {
	Challenge,
	Credential,
	ErrorCode,
	IssuerInfo,
	Presentation,
	VerificationResult,
} from "./api";
import {
	encodeAllMessages,
	encodeCredentialHeader,
	encodeMessage,
	encodePresentationHeader,
	fromBase64Url,
	toBase64Url,
} from "./codec";
import {
	ATTRIBUTES,
	ATTRIBUTE_BY_KEY,
	ATTRIBUTE_COUNT,
	type AttributeKey,
	POLICY_BY_ID,
	type PolicyId,
	SCHEMA_ID,
} from "./schema";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function todayIsoDate(now: Date = new Date()): string {
	return now.toISOString().slice(0, 10);
}

/**
 * Verifies the issuer's BBS signature over a full credential locally on the holder's device.
 */
export function verifyCredential(issuer: IssuerInfo, credential: Credential): boolean {
	try {
		if (credential.v !== 1 || credential.schemaId !== SCHEMA_ID) return false;
		if (credential.keyId !== issuer.keyId) return false;
		const pk = fromBase64Url(issuer.publicKey);
		const sig = fromBase64Url(credential.signature);
		const header = encodeCredentialHeader(credential.schemaId, credential.keyId);
		const messages = encodeAllMessages(credential.values);
		return verify(pk, sig, header, messages);
	} catch {
		return false;
	}
}

/**
 * Generates a fresh zero-knowledge selective-disclosure BBS proof client-side.
 * Disclosed attributes are automatically sorted by index in strictly increasing order.
 */
export function present(
	issuer: IssuerInfo,
	credential: Credential,
	challenge: Challenge,
	discloseKeys: readonly AttributeKey[],
	rng?: RandomScalarsFn,
): Presentation {
	if (credential.keyId !== issuer.keyId || challenge.keyId !== issuer.keyId) {
		throw new Error("Credential or challenge keyId does not match issuer");
	}

	const uniqueIndexes = Array.from(
		new Set(discloseKeys.map((key) => ATTRIBUTE_BY_KEY[key].index)),
	).sort((a, b) => a - b);

	const pk = fromBase64Url(issuer.publicKey);
	const sig = fromBase64Url(credential.signature);
	const header = encodeCredentialHeader(credential.schemaId, credential.keyId);
	const ph = encodePresentationHeader(challenge);
	const messages = encodeAllMessages(credential.values);

	const proof = proofGen(pk, sig, header, ph, messages, uniqueIndexes, rng);

	return {
		v: 1,
		challengeId: challenge.id,
		keyId: credential.keyId,
		disclosed: uniqueIndexes.map((index) => {
			const spec = ATTRIBUTES[index]!;
			return { index, value: credential.values[spec.key] };
		}),
		proof: toBase64Url(proof),
	};
}

export type VerifyPresentationOutcome =
	| { ok: true; result: VerificationResult }
	| { ok: false; code: ErrorCode; message: string };

/**
 * Verifies a BBS selective-disclosure presentation against a challenge, policy,
 * expiration dates, and the trusted issuer public key.
 * Shared identically by both the server and offline browser verifier.
 */
export function verifyPresentation(
	issuer: IssuerInfo,
	challenge: Challenge,
	presentation: Presentation,
	now: Date = new Date(),
): VerifyPresentationOutcome {
	if (presentation.v !== 1) {
		return { ok: false, code: "BAD_REQUEST", message: "Unsupported presentation version" };
	}
	if (presentation.challengeId !== challenge.id) {
		return { ok: false, code: "BAD_REQUEST", message: "Presentation challengeId mismatch" };
	}
	if (presentation.keyId !== issuer.keyId || challenge.keyId !== issuer.keyId) {
		return { ok: false, code: "INVALID_PROOF", message: "Untrusted or mismatched issuer keyId" };
	}

	const expiresMs = Date.parse(challenge.expiresAt);
	if (Number.isNaN(expiresMs) || now.getTime() > expiresMs) {
		return { ok: false, code: "CHALLENGE_EXPIRED", message: "Challenge has expired" };
	}

	// Validate strictly increasing, unique, in-range disclosed indexes
	const disclosedIndexes: number[] = [];
	const disclosedMessages: Uint8Array[] = [];
	const disclosedMap: Partial<Record<AttributeKey, string>> = {};
	let prevIndex = -1;

	for (const entry of presentation.disclosed) {
		if (
			!Number.isInteger(entry.index) ||
			entry.index < 0 ||
			entry.index >= ATTRIBUTE_COUNT ||
			entry.index <= prevIndex
		) {
			return {
				ok: false,
				code: "BAD_REQUEST",
				message: "Disclosed indexes must be unique, in range, and strictly increasing",
			};
		}
		if (entry.value !== entry.value.normalize("NFC")) {
			return {
				ok: false,
				code: "BAD_REQUEST",
				message: "Disclosed values must be NFC-normalized",
			};
		}
		prevIndex = entry.index;
		const spec = ATTRIBUTES[entry.index]!;
		disclosedIndexes.push(entry.index);
		disclosedMessages.push(encodeMessage(spec.index, spec.key, entry.value));
		disclosedMap[spec.key] = entry.value;
	}

	// Enforce policy required attributes and value constraints
	const policy = Object.hasOwn(POLICY_BY_ID, challenge.policyId)
		? POLICY_BY_ID[challenge.policyId]
		: undefined;
	if (!policy) {
		return { ok: false, code: "BAD_REQUEST", message: "Unknown challenge policy" };
	}
	for (const reqKey of policy.required) {
		if (!(reqKey in disclosedMap)) {
			return {
				ok: false,
				code: "POLICY_NOT_SATISFIED",
				message: `Required attribute "${reqKey}" was not disclosed`,
			};
		}
	}
	if (policy.constraints) {
		for (const [key, allowedValues] of Object.entries(policy.constraints) as [
			AttributeKey,
			readonly string[],
		][]) {
			const val = disclosedMap[key];
			if (val === undefined || !allowedValues.includes(val)) {
				return {
					ok: false,
					code: "POLICY_NOT_SATISFIED",
					message: `Attribute "${key}" does not satisfy policy requirement`,
				};
			}
		}
	}

	// Enforce credential expiry if `valid_until` was disclosed (all built-in policies require it)
	if (disclosedMap.valid_until !== undefined) {
		if (!ISO_DATE_RE.test(disclosedMap.valid_until) || disclosedMap.valid_until < todayIsoDate(now)) {
			return {
				ok: false,
				code: "CREDENTIAL_EXPIRED",
				message: "Credential has expired",
			};
		}
	}

	let pk: Uint8Array;
	let proofBytes: Uint8Array;
	try {
		pk = fromBase64Url(issuer.publicKey);
		proofBytes = fromBase64Url(presentation.proof);
	} catch {
		return { ok: false, code: "BAD_REQUEST", message: "Malformed base64url encoding" };
	}

	const header = encodeCredentialHeader(issuer.schemaId, issuer.keyId);
	const ph = encodePresentationHeader(challenge);

	// Ensure proof covers exact schema attribute count (L = R + U === ATTRIBUTE_COUNT)
	const expectedProofLen = 272 + 32 * (ATTRIBUTE_COUNT - disclosedIndexes.length);
	if (proofBytes.length !== expectedProofLen) {
		return {
			ok: false,
			code: "INVALID_PROOF",
			message: `Invalid proof length: expected ${expectedProofLen} bytes, got ${proofBytes.length}`,
		};
	}

	const valid = proofVerify(pk, proofBytes, header, ph, disclosedMessages, disclosedIndexes);
	if (!valid) {
		return { ok: false, code: "INVALID_PROOF", message: "BBS proof verification failed" };
	}

	const hiddenKeys = ATTRIBUTES.filter((a) => !(a.key in disclosedMap)).map((a) => a.key);

	return {
		ok: true,
		result: {
			disclosed: disclosedMap,
			hiddenKeys,
			verifiedAt: now.toISOString(),
			proofBytes: proofBytes.length,
			disclosedCount: disclosedIndexes.length,
			undisclosedCount: ATTRIBUTE_COUNT - disclosedIndexes.length,
		},
	};
}

/**
 * Returns the minimal set of attributes required by a challenge (no optional ones selected).
 */
export function defaultDisclosure(challenge: Challenge): AttributeKey[] {
	return [...challenge.required];
}

/**
 * Checks locally whether a holder's credential can satisfy a challenge's policy
 * and expiry requirements before generating a BBS proof.
 */
export function canSatisfyChallenge(
	credential: Credential,
	challenge: Challenge,
	now: Date = new Date(),
): { ok: true } | { ok: false; reason: string } {
	if (credential.keyId !== challenge.keyId) {
		return { ok: false, reason: "Credential was issued by a different key than requested." };
	}
	const expiresMs = Date.parse(challenge.expiresAt);
	if (Number.isNaN(expiresMs) || now.getTime() > expiresMs) {
		return { ok: false, reason: "This verification challenge has expired." };
	}
	if (!ISO_DATE_RE.test(credential.values.valid_until) || credential.values.valid_until < todayIsoDate(now)) {
		return { ok: false, reason: "Your BBS Pass credential has expired. Re-issue a fresh pass." };
	}
	const policy = Object.hasOwn(POLICY_BY_ID, challenge.policyId)
		? POLICY_BY_ID[challenge.policyId]
		: undefined;
	if (!policy) {
		return { ok: false, reason: "Unknown challenge policy." };
	}
	if (policy.constraints) {
		for (const [key, allowed] of Object.entries(policy.constraints) as [
			AttributeKey,
			readonly string[],
		][]) {
			const val = credential.values[key];
			if (!allowed.includes(val)) {
				return {
					ok: false,
					reason: `Requires ${ATTRIBUTE_BY_KEY[key].label} to be ${allowed.join(" or ")} (yours is "${val}").`,
				};
			}
		}
	}
	return { ok: true };
}

/**
 * Creates a self-contained offline challenge on the verifier's device using WebCrypto.
 */
export function createOfflineChallenge(
	issuer: IssuerInfo,
	policyId: PolicyId,
	options?: {
		ttlSeconds?: number;
		verifierLabel?: string;
		audience?: string;
	},
): Challenge {
	const policy = POLICY_BY_ID[policyId];
	const idBytes = new Uint8Array(12);
	const nonceBytes = new Uint8Array(32);
	crypto.getRandomValues(idBytes);
	crypto.getRandomValues(nonceBytes);

	const now = Date.now();
	const ttlMs = (options?.ttlSeconds ?? 300) * 1000;

	return {
		id: toBase64Url(idBytes),
		nonce: toBase64Url(nonceBytes),
		audience: options?.audience ?? "offline-verifier",
		policyId,
		required: [...policy.required],
		optional: [...policy.optional],
		keyId: issuer.keyId,
		createdAt: new Date(now).toISOString(),
		expiresAt: new Date(now + ttlMs).toISOString(),
		...(options?.verifierLabel ? { verifierLabel: options.verifierLabel } : {}),
	};
}
