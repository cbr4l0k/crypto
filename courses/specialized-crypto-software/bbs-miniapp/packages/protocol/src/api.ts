import type { AttributeKey, PolicyId, SchemaId } from "./schema";

export type B64u = string;

export type ErrorCode =
	| "UNAUTHORIZED"
	| "INIT_DATA_EXPIRED"
	| "BAD_REQUEST"
	| "NOT_FOUND"
	| "CHALLENGE_EXPIRED"
	| "CHALLENGE_CONSUMED"
	| "POLICY_NOT_SATISFIED"
	| "CREDENTIAL_EXPIRED"
	| "INVALID_PROOF"
	| "RATE_LIMITED"
	| "INTERNAL_ERROR";

export interface ApiErrorBody {
	error: {
		code: ErrorCode;
		message: string;
	};
}

export interface IssuerInfo {
	schemaId: SchemaId;
	keyId: string;
	publicKey: B64u;
	publicKeyFingerprint: string;
	header: B64u;
	botUsername: string | null;
	miniAppShortName: string | null;
	devAuthEnabled: boolean;
}

export type AttributeValues = Record<AttributeKey, string>;

export interface Credential {
	v: 1;
	schemaId: SchemaId;
	keyId: string;
	signature: B64u;
	values: AttributeValues;
	issuedAt: string;
}

export interface Challenge {
	id: string;
	nonce: B64u;
	audience: string;
	policyId: PolicyId;
	required: AttributeKey[];
	optional: AttributeKey[];
	keyId: string;
	createdAt: string;
	expiresAt: string;
	/** Optional display label for who created the request (never required for crypto). */
	verifierLabel?: string;
}

export interface DisclosedAttribute {
	index: number;
	value: string;
}

export interface Presentation {
	v: 1;
	challengeId: string;
	keyId: string;
	disclosed: DisclosedAttribute[];
	proof: B64u;
}

export type ChallengeStatus = "pending" | "verified" | "expired";

export interface VerificationResult {
	disclosed: Partial<Record<AttributeKey, string>>;
	hiddenKeys: AttributeKey[];
	verifiedAt: string;
	proofBytes: number;
	disclosedCount: number;
	undisclosedCount: number;
}

export interface IssueCredentialRequest {
	ageOver18: boolean;
}

export interface IssueCredentialResponse {
	credential: Credential;
	issuer: IssuerInfo;
}

export interface CreateChallengeRequest {
	policyId: PolicyId;
}

export interface CreateChallengeResponse {
	challenge: Challenge;
	deepLink: string;
	qrPayload: string;
}

export interface GetChallengeResponse {
	challenge: Challenge;
	status: ChallengeStatus;
	result?: VerificationResult;
}

export interface SubmitPresentationResponse {
	ok: true;
	verifiedAt: string;
	result: VerificationResult;
}

export interface DevInitDataRequest {
	user: {
		id: number;
		first_name: string;
		username?: string;
		is_premium?: boolean;
		language_code?: string;
	};
}

export interface DevInitDataResponse {
	initData: string;
}

export const API_ROUTES = {
	issuer: "/api/issuer",
	credentials: "/api/credentials",
	challenges: "/api/challenges",
	challengeById: (id: string) => `/api/challenges/${encodeURIComponent(id)}`,
	challengePresentations: (id: string) => `/api/challenges/${encodeURIComponent(id)}/presentations`,
	devInitData: "/api/dev/init-data",
	telegramWebhook: "/api/telegram/webhook",
} as const;
