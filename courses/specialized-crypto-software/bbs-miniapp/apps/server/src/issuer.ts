import { createHash, randomBytes } from "node:crypto";
import { keyGen, sign, skToPk } from "@me/bbs";
import {
	type AttributeValues,
	type Credential,
	encodeAllMessages,
	encodeCredentialHeader,
	type IssuerInfo,
	SCHEMA_ID,
	type Tier,
	toBase64Url,
	utf8ToBytes,
} from "@me/protocol";
import type { TelegramUser } from "./auth";
import type { ServerConfig } from "./env";

function hexToBytes(hex: string): Uint8Array {
	const out = new Uint8Array(hex.length / 2);
	for (let i = 0; i < out.length; i++) {
		out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	}
	return out;
}

function formatFingerprint(sha256Hex: string): string {
	return sha256Hex
		.slice(0, 16)
		.match(/.{1,2}/g)!
		.join(":");
}

function truncateCodePoints(value: string, max: number): string {
	return Array.from(value.trim()).slice(0, max).join("");
}

export function addDaysIsoDate(days: number, now: Date = new Date()): string {
	const target = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
	return target.toISOString().slice(0, 10);
}

export class IssuerService {
	private readonly sk: bigint;
	private readonly pk: Uint8Array;
	private readonly header: Uint8Array;
	readonly keyId: string;
	readonly fingerprint: string;
	private readonly config: ServerConfig;

	constructor(config: ServerConfig) {
		this.config = config;
		const seedBytes = hexToBytes(config.issuerSeedHex);
		this.sk = keyGen(seedBytes, utf8ToBytes(SCHEMA_ID));
		this.pk = skToPk(this.sk);

		const digest = createHash("sha256").update(this.pk).digest("hex");
		this.keyId = `bbs-${digest.slice(0, 12)}`;
		this.fingerprint = formatFingerprint(digest);
		this.header = encodeCredentialHeader(SCHEMA_ID, this.keyId);
	}

	getIssuerInfo(): IssuerInfo {
		return {
			schemaId: SCHEMA_ID,
			keyId: this.keyId,
			publicKey: toBase64Url(this.pk),
			publicKeyFingerprint: this.fingerprint,
			header: toBase64Url(this.header),
			botUsername: this.config.botUsername,
			miniAppShortName: this.config.miniAppShortName,
			devAuthEnabled: this.config.devAuth,
		};
	}

	issueCredential(
		user: TelegramUser,
		tier: Tier,
		ageOver18: boolean,
		now: Date = new Date(),
	): {
		issuanceId: string;
		credential: Credential;
		validUntil: string;
		signMs: number;
	} {
		const validUntil = addDaysIsoDate(this.config.credentialTtlDays, now);
		const values: AttributeValues = {
			first_name: truncateCodePoints(user.first_name, 64),
			username: truncateCodePoints(user.username ?? "", 64),
			is_premium: user.is_premium ? "true" : "false",
			language: truncateCodePoints(user.language_code ?? "unknown", 16),
			tier,
			age_over_18: ageOver18 ? "true" : "false",
			valid_until: validUntil,
		};

		const messages = encodeAllMessages(values);
		const start = performance.now();
		const signature = sign(this.sk, this.pk, this.header, messages);
		const signMs = Math.round((performance.now() - start) * 100) / 100;

		return {
			issuanceId: toBase64Url(randomBytes(12)),
			validUntil,
			signMs,
			credential: {
				v: 1,
				schemaId: SCHEMA_ID,
				keyId: this.keyId,
				signature: toBase64Url(signature),
				values,
				issuedAt: now.toISOString(),
			},
		};
	}
}
