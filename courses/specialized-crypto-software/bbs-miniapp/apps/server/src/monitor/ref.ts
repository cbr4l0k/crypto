import { createHmac, randomBytes } from "node:crypto";
import type { ChallengeRef } from "@me/protocol";
import type { AppDatabase } from "../db";

const SALT_KV_KEY = "monitor_salt";

export function createChallengeRefHasher(
	db: AppDatabase,
): (challengeId: string) => ChallengeRef {
	let saltHex = db.getKv(SALT_KV_KEY);
	if (!saltHex || !/^[0-9a-f]{64}$/i.test(saltHex)) {
		saltHex = randomBytes(32).toString("hex");
		db.setKv(SALT_KV_KEY, saltHex);
	}
	const salt = Buffer.from(saltHex, "hex");

	return (challengeId: string): ChallengeRef => {
		const digest = createHmac("sha256", salt).update(challengeId).digest("hex");
		return `c-${digest.slice(0, 8)}`;
	};
}
