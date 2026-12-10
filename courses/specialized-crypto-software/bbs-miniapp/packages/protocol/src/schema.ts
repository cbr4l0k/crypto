export const SCHEMA_ID = "bbs-pass/v1" as const;

export type SchemaId = typeof SCHEMA_ID;

export type AttributeKey =
	| "first_name"
	| "username"
	| "is_premium"
	| "language"
	| "tier"
	| "age_over_18"
	| "valid_until";

export type AttributeSource = "telegram" | "issuer" | "self";

export type Tier = "member" | "speaker" | "organizer";

export const TIERS: readonly Tier[] = ["member", "speaker", "organizer"] as const;

export interface AttributeSpec {
	readonly index: number;
	readonly key: AttributeKey;
	readonly label: string;
	readonly description: string;
	readonly source: AttributeSource;
}

/**
 * Fixed-position attribute schema for `bbs-pass/v1`.
 * Order is protocol-critical: each BBS message position corresponds to its index.
 * Telegram user ID is intentionally omitted so selective proofs stay unlinkable.
 */
export const ATTRIBUTES: readonly AttributeSpec[] = [
	{
		index: 0,
		key: "first_name",
		label: "First Name",
		description: "Verified by Telegram initData",
		source: "telegram",
	},
	{
		index: 1,
		key: "username",
		label: "Username",
		description: "Telegram @handle (if set)",
		source: "telegram",
	},
	{
		index: 2,
		key: "is_premium",
		label: "Telegram Premium",
		description: "Verified Telegram Premium status",
		source: "telegram",
	},
	{
		index: 3,
		key: "language",
		label: "Language",
		description: "Telegram client language code",
		source: "telegram",
	},
	{
		index: 4,
		key: "tier",
		label: "Access Tier",
		description: "Issuer-assigned role (member / speaker / organizer)",
		source: "issuer",
	},
	{
		index: 5,
		key: "age_over_18",
		label: "Age 18+",
		description: "Self-declared demo claim",
		source: "self",
	},
	{
		index: 6,
		key: "valid_until",
		label: "Valid Until",
		description: "Credential expiration date (YYYY-MM-DD)",
		source: "issuer",
	},
] as const;

export const ATTRIBUTE_COUNT = ATTRIBUTES.length;

export const ATTRIBUTE_BY_KEY: Readonly<Record<AttributeKey, AttributeSpec>> = {
	first_name: ATTRIBUTES[0]!,
	username: ATTRIBUTES[1]!,
	is_premium: ATTRIBUTES[2]!,
	language: ATTRIBUTES[3]!,
	tier: ATTRIBUTES[4]!,
	age_over_18: ATTRIBUTES[5]!,
	valid_until: ATTRIBUTES[6]!,
};

export const ATTRIBUTE_KEYS: readonly AttributeKey[] = ATTRIBUTES.map((a) => a.key);

export type PolicyId = "premium" | "adult" | "speaker-door" | "full-profile";

export interface Policy {
	readonly id: PolicyId;
	readonly title: string;
	readonly description: string;
	readonly required: readonly AttributeKey[];
	readonly optional: readonly AttributeKey[];
	/**
	 * Optional value constraints checked during verification (e.g. `is_premium === "true"`).
	 */
	readonly constraints?: Readonly<Partial<Record<AttributeKey, readonly string[]>>>;
}

export const POLICIES: readonly Policy[] = [
	{
		id: "premium",
		title: "Premium Check",
		description: "Prove Telegram Premium membership without revealing your name or handle.",
		required: ["is_premium", "valid_until"],
		optional: ["tier", "language"],
		constraints: {
			is_premium: ["true"],
		},
	},
	{
		id: "adult",
		title: "18+ Gate",
		description: "Prove you are 18+ (demo claim) without revealing any identity attributes.",
		required: ["age_over_18", "valid_until"],
		optional: ["tier"],
		constraints: {
			age_over_18: ["true"],
		},
	},
	{
		id: "speaker-door",
		title: "Speaker / Organizer Door",
		description: "Prove speaker or organizer access tier while keeping other fields hidden.",
		required: ["tier", "valid_until"],
		optional: ["first_name", "username"],
		constraints: {
			tier: ["speaker", "organizer"],
		},
	},
	{
		id: "full-profile",
		title: "Full Disclosure",
		description: "Disclose all 7 attributes (contrasts full disclosure with selective proofs).",
		required: [
			"first_name",
			"username",
			"is_premium",
			"language",
			"tier",
			"age_over_18",
			"valid_until",
		],
		optional: [],
	},
] as const;

export const POLICY_BY_ID: Readonly<Record<PolicyId, Policy>> = {
	premium: POLICIES[0]!,
	adult: POLICIES[1]!,
	"speaker-door": POLICIES[2]!,
	"full-profile": POLICIES[3]!,
};

export function isPolicyId(value: string): value is PolicyId {
	return Object.hasOwn(POLICY_BY_ID, value);
}

export function isAttributeKey(value: string): value is AttributeKey {
	return Object.hasOwn(ATTRIBUTE_BY_KEY, value);
}

export function isTier(value: string): value is Tier {
	return (TIERS as readonly string[]).includes(value);
}
