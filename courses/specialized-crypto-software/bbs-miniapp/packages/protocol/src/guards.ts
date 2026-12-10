import type {
	AttributeValues,
	CreateChallengeRequest,
	Credential,
	DevInitDataRequest,
	DisclosedAttribute,
	IssueCredentialRequest,
	Presentation,
} from "./api";
import { ATTRIBUTES, ATTRIBUTE_COUNT, isPolicyId, SCHEMA_ID } from "./schema";

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseIssueCredentialRequest(input: unknown): IssueCredentialRequest | null {
	if (!isRecord(input)) return null;
	if (typeof input.ageOver18 !== "boolean") return null;
	return { ageOver18: input.ageOver18 };
}

export function parseCreateChallengeRequest(input: unknown): CreateChallengeRequest | null {
	if (!isRecord(input)) return null;
	if (typeof input.policyId !== "string" || !isPolicyId(input.policyId)) return null;
	return { policyId: input.policyId };
}

export function parsePresentation(input: unknown): Presentation | null {
	if (!isRecord(input)) return null;
	if (input.v !== 1) return null;
	if (typeof input.challengeId !== "string" || input.challengeId.length < 8 || input.challengeId.length > 64) {
		return null;
	}
	if (typeof input.keyId !== "string" || input.keyId.length === 0 || input.keyId.length > 64) {
		return null;
	}
	if (typeof input.proof !== "string" || input.proof.length === 0 || input.proof.length > 4096) {
		return null;
	}
	if (!Array.isArray(input.disclosed) || input.disclosed.length > ATTRIBUTE_COUNT) {
		return null;
	}
	const disclosed: DisclosedAttribute[] = [];
	let prevIndex = -1;
	for (const item of input.disclosed) {
		if (!isRecord(item)) return null;
		if (
			typeof item.index !== "number" ||
			!Number.isInteger(item.index) ||
			item.index < 0 ||
			item.index >= ATTRIBUTE_COUNT ||
			item.index <= prevIndex
		) {
			return null;
		}
		if (typeof item.value !== "string" || item.value.length > 256 || item.value !== item.value.normalize("NFC")) {
			return null;
		}
		prevIndex = item.index;
		disclosed.push({ index: item.index, value: item.value });
	}
	return {
		v: 1,
		challengeId: input.challengeId,
		keyId: input.keyId,
		disclosed,
		proof: input.proof,
	};
}

export function parseCredential(input: unknown): Credential | null {
	if (!isRecord(input)) return null;
	if (input.v !== 1 || input.schemaId !== SCHEMA_ID) return null;
	if (typeof input.keyId !== "string" || typeof input.signature !== "string" || typeof input.issuedAt !== "string") {
		return null;
	}
	if (!isRecord(input.values)) return null;
	const values = {} as AttributeValues;
	for (const spec of ATTRIBUTES) {
		const raw = input.values[spec.key];
		if (typeof raw !== "string") return null;
		values[spec.key] = raw;
	}
	return {
		v: 1,
		schemaId: SCHEMA_ID,
		keyId: input.keyId,
		signature: input.signature,
		values,
		issuedAt: input.issuedAt,
	};
}

export function parseDevInitDataRequest(input: unknown): DevInitDataRequest | null {
	if (!isRecord(input) || !isRecord(input.user)) return null;
	const u = input.user;
	if (typeof u.id !== "number" || !Number.isInteger(u.id) || u.id <= 0) return null;
	if (typeof u.first_name !== "string" || u.first_name.trim().length === 0) return null;
	if (u.username !== undefined && typeof u.username !== "string") return null;
	if (u.is_premium !== undefined && typeof u.is_premium !== "boolean") return null;
	if (u.language_code !== undefined && typeof u.language_code !== "string") return null;
	return {
		user: {
			id: u.id,
			first_name: u.first_name,
			...(u.username !== undefined ? { username: u.username } : {}),
			...(u.is_premium !== undefined ? { is_premium: u.is_premium } : {}),
			...(u.language_code !== undefined ? { language_code: u.language_code } : {}),
		},
	};
}
