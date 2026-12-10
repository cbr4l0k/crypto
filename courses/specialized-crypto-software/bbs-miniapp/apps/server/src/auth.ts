import { createHmac, timingSafeEqual } from "node:crypto";

export interface TelegramUser {
	id: number;
	first_name: string;
	last_name?: string;
	username?: string;
	language_code?: string;
	is_premium?: boolean;
}

export interface VerifiedInitData {
	user: TelegramUser;
	authDate: number;
	queryId?: string;
	startParam?: string;
}

export type InitDataVerifyResult =
	| { ok: true; data: VerifiedInitData }
	| { ok: false; code: "UNAUTHORIZED" | "INIT_DATA_EXPIRED"; message: string };

const MAX_AUTH_AGE_SECONDS = 24 * 60 * 60;
const MAX_FUTURE_SKEW_SECONDS = 60;

/**
 * Verifies raw Telegram Mini App `initData` using HMAC-SHA256 per Telegram's spec:
 *   secret = HMAC_SHA256(key="WebAppData", msg=botToken)
 *   hash   = hex(HMAC_SHA256(key=secret, msg=sorted_kv_joined_by_newline))
 */
export function verifyTelegramInitData(
	rawInitData: string,
	botToken: string,
	nowSeconds: number = Math.floor(Date.now() / 1000),
): InitDataVerifyResult {
	if (!rawInitData || !botToken) {
		return { ok: false, code: "UNAUTHORIZED", message: "Missing Telegram initData" };
	}

	const pairs = new Map<string, string>();
	for (const segment of rawInitData.split("&")) {
		if (!segment) continue;
		const eqIdx = segment.indexOf("=");
		if (eqIdx <= 0) {
			return { ok: false, code: "UNAUTHORIZED", message: "Malformed initData parameter" };
		}
		let key: string;
		let value: string;
		try {
			key = decodeURIComponent(segment.slice(0, eqIdx));
			value = decodeURIComponent(segment.slice(eqIdx + 1).replace(/\+/g, " "));
		} catch {
			return { ok: false, code: "UNAUTHORIZED", message: "Malformed percent-encoding in initData" };
		}
		if (pairs.has(key)) {
			return { ok: false, code: "UNAUTHORIZED", message: "Duplicate parameter in initData" };
		}
		pairs.set(key, value);
	}

	const providedHash = pairs.get("hash");
	if (!providedHash || !/^[0-9a-f]{64}$/i.test(providedHash)) {
		return { ok: false, code: "UNAUTHORIZED", message: "Missing or invalid initData hash" };
	}

	const checkEntries: string[] = [];
	for (const [key, value] of pairs.entries()) {
		if (key === "hash") continue;
		checkEntries.push(`${key}=${value}`);
	}
	checkEntries.sort();
	const dataCheckString = checkEntries.join("\n");

	const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
	const expectedHex = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

	const a = Buffer.from(expectedHex, "hex");
	const b = Buffer.from(providedHash.toLowerCase(), "hex");
	if (a.length !== b.length || !timingSafeEqual(a, b)) {
		return { ok: false, code: "UNAUTHORIZED", message: "Invalid Telegram initData signature" };
	}

	const authDateRaw = pairs.get("auth_date");
	const authDate = Number(authDateRaw);
	if (!authDateRaw || !Number.isInteger(authDate)) {
		return { ok: false, code: "UNAUTHORIZED", message: "Invalid auth_date in initData" };
	}
	if (nowSeconds - authDate > MAX_AUTH_AGE_SECONDS || authDate - nowSeconds > MAX_FUTURE_SKEW_SECONDS) {
		return { ok: false, code: "INIT_DATA_EXPIRED", message: "Telegram initData has expired" };
	}

	const userRaw = pairs.get("user");
	if (!userRaw) {
		return { ok: false, code: "UNAUTHORIZED", message: "Missing user in initData" };
	}

	let parsedUser: unknown;
	try {
		parsedUser = JSON.parse(userRaw);
	} catch {
		return { ok: false, code: "UNAUTHORIZED", message: "Malformed user JSON in initData" };
	}

	if (
		typeof parsedUser !== "object" ||
		parsedUser === null ||
		typeof (parsedUser as Record<string, unknown>).id !== "number" ||
		typeof (parsedUser as Record<string, unknown>).first_name !== "string"
	) {
		return { ok: false, code: "UNAUTHORIZED", message: "Incomplete user object in initData" };
	}

	const u = parsedUser as TelegramUser;
	return {
		ok: true,
		data: {
			user: {
				id: u.id,
				first_name: u.first_name,
				...(typeof u.last_name === "string" ? { last_name: u.last_name } : {}),
				...(typeof u.username === "string" ? { username: u.username } : {}),
				...(typeof u.language_code === "string" ? { language_code: u.language_code } : {}),
				...(typeof u.is_premium === "boolean" ? { is_premium: u.is_premium } : {}),
			},
			authDate,
			...(pairs.has("query_id") ? { queryId: pairs.get("query_id") } : {}),
			...(pairs.has("start_param") ? { startParam: pairs.get("start_param") } : {}),
		},
	};
}

/**
 * Mints a validly signed Telegram `initData` string using the same HMAC construction.
 * Used exclusively in tests and when `DEV_AUTH=1` in non-production environments.
 */
export function mintTelegramInitData(
	user: TelegramUser,
	botToken: string,
	authDate: number = Math.floor(Date.now() / 1000),
): string {
	const params: Record<string, string> = {
		auth_date: String(authDate),
		user: JSON.stringify(user),
	};
	const checkString = Object.keys(params)
		.sort()
		.map((k) => `${k}=${params[k]}`)
		.join("\n");

	const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
	const hash = createHmac("sha256", secretKey).update(checkString).digest("hex");

	const search = new URLSearchParams({
		...params,
		hash,
	});
	return search.toString();
}

export function extractTmaAuthHeader(request: Request): string | null {
	const header = request.headers.get("authorization");
	if (!header) return null;
	if (!header.toLowerCase().startsWith("tma ")) return null;
	return header.slice(4).trim() || null;
}
