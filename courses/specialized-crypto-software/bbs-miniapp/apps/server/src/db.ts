import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Challenge, ChallengeStatus, PolicyId, Tier, VerificationResult } from "@me/protocol";
import { POLICY_BY_ID } from "@me/protocol";

export interface UserRow {
	tg_id: number;
	first_name: string;
	username: string | null;
	tier: Tier;
	created_at: number;
}

export interface ChallengeRecord {
	challenge: Challenge;
	verifierTgId: number;
	status: ChallengeStatus;
	attempts: number;
	result?: VerificationResult;
}

interface RawChallengeRow {
	id: string;
	nonce: string;
	audience: string;
	verifier_tg_id: number;
	verifier_label: string | null;
	policy_id: PolicyId;
	key_id: string;
	status: "pending" | "verified";
	attempts: number;
	created_at: number;
	expires_at: number;
	verified_at: number | null;
	result_json: string | null;
}

export class AppDatabase {
	readonly db: Database;

	constructor(dbPath: string) {
		if (dbPath !== ":memory:") {
			mkdirSync(dirname(dbPath), { recursive: true });
		}
		this.db = new Database(dbPath, { create: true });
		this.db.exec("PRAGMA journal_mode = WAL;");
		this.db.exec("PRAGMA foreign_keys = ON;");
		this.migrate();
	}

	private migrate(): void {
		this.db.exec(`
			CREATE TABLE IF NOT EXISTS users (
				tg_id INTEGER PRIMARY KEY,
				first_name TEXT NOT NULL,
				username TEXT,
				tier TEXT NOT NULL DEFAULT 'member',
				created_at INTEGER NOT NULL
			);

			CREATE TABLE IF NOT EXISTS issuances (
				id TEXT PRIMARY KEY,
				tg_id INTEGER NOT NULL REFERENCES users(tg_id),
				key_id TEXT NOT NULL,
				issued_at INTEGER NOT NULL,
				valid_until TEXT NOT NULL
			);

			CREATE TABLE IF NOT EXISTS challenges (
				id TEXT PRIMARY KEY,
				nonce TEXT NOT NULL,
				audience TEXT NOT NULL,
				verifier_tg_id INTEGER NOT NULL,
				verifier_label TEXT,
				policy_id TEXT NOT NULL,
				key_id TEXT NOT NULL,
				status TEXT NOT NULL CHECK (status IN ('pending', 'verified')),
				attempts INTEGER NOT NULL DEFAULT 0,
				created_at INTEGER NOT NULL,
				expires_at INTEGER NOT NULL,
				verified_at INTEGER,
				result_json TEXT
			);

			CREATE TABLE IF NOT EXISTS kv (
				key TEXT PRIMARY KEY,
				value TEXT NOT NULL
			);

			CREATE TABLE IF NOT EXISTS bot_updates (
				update_id INTEGER PRIMARY KEY,
				processed_at INTEGER NOT NULL
			);
		`);
	}

	upsertUser(user: { id: number; first_name: string; username?: string }, nowSec = Math.floor(Date.now() / 1000)): UserRow {
		this.db
			.query(
				`INSERT INTO users (tg_id, first_name, username, tier, created_at)
				 VALUES ($id, $firstName, $username, 'member', $createdAt)
				 ON CONFLICT(tg_id) DO UPDATE SET
				   first_name = excluded.first_name,
				   username = excluded.username`,
			)
			.run({
				$id: user.id,
				$firstName: user.first_name,
				$username: user.username ?? null,
				$createdAt: nowSec,
			});

		return this.getUserById(user.id)!;
	}

	getUserById(tgId: number): UserRow | null {
		return (
			this.db
				.query<UserRow, { $id: number }>("SELECT tg_id, first_name, username, tier, created_at FROM users WHERE tg_id = $id")
				.get({ $id: tgId }) ?? null
		);
	}

	setUserTierById(tgId: number, tier: Tier): boolean {
		const res = this.db
			.query("UPDATE users SET tier = $tier WHERE tg_id = $id")
			.run({ $tier: tier, $id: tgId });
		return res.changes > 0;
	}

	setUserTierByUsername(
		username: string,
		tier: Tier,
	): { ok: true } | { ok: false; reason: "not_found" | "ambiguous" } {
		const normalized = username.replace(/^@/, "").toLowerCase();
		const matches = this.db
			.query<{ tg_id: number }, { $username: string }>(
				"SELECT tg_id FROM users WHERE LOWER(username) = $username",
			)
			.all({ $username: normalized });
		if (matches.length === 0) return { ok: false, reason: "not_found" };
		if (matches.length > 1) return { ok: false, reason: "ambiguous" };
		this.setUserTierById(matches[0]!.tg_id, tier);
		return { ok: true };
	}

	recordIssuance(entry: { id: string; tgId: number; keyId: string; issuedAt: number; validUntil: string }): void {
		this.db
			.query(
				`INSERT INTO issuances (id, tg_id, key_id, issued_at, valid_until)
				 VALUES ($id, $tgId, $keyId, $issuedAt, $validUntil)`,
			)
			.run({
				$id: entry.id,
				$tgId: entry.tgId,
				$keyId: entry.keyId,
				$issuedAt: entry.issuedAt,
				$validUntil: entry.validUntil,
			});
	}

	createChallenge(input: {
		id: string;
		nonce: string;
		audience: string;
		verifierTgId: number;
		verifierLabel?: string;
		policyId: PolicyId;
		keyId: string;
		createdAtMs: number;
		expiresAtMs: number;
	}): ChallengeRecord {
		this.db
			.query(
				`INSERT INTO challenges (
					id, nonce, audience, verifier_tg_id, verifier_label,
					policy_id, key_id, status, attempts, created_at, expires_at
				) VALUES (
					$id, $nonce, $audience, $verifierTgId, $verifierLabel,
					$policyId, $keyId, 'pending', 0, $createdAt, $expiresAt
				)`,
			)
			.run({
				$id: input.id,
				$nonce: input.nonce,
				$audience: input.audience,
				$verifierTgId: input.verifierTgId,
				$verifierLabel: input.verifierLabel ?? null,
				$policyId: input.policyId,
				$keyId: input.keyId,
				$createdAt: input.createdAtMs,
				$expiresAt: input.expiresAtMs,
			});

		return this.getChallenge(input.id, input.createdAtMs)!;
	}

	getChallenge(id: string, nowMs = Date.now()): ChallengeRecord | null {
		const row = this.db
			.query<RawChallengeRow, { $id: string }>("SELECT * FROM challenges WHERE id = $id")
			.get({ $id: id });
		if (!row) return null;

		const policy = POLICY_BY_ID[row.policy_id];
		const status: ChallengeStatus =
			row.status === "verified" ? "verified" : nowMs > row.expires_at ? "expired" : "pending";

		const challenge: Challenge = {
			id: row.id,
			nonce: row.nonce,
			audience: row.audience,
			policyId: row.policy_id,
			required: [...policy.required],
			optional: [...policy.optional],
			keyId: row.key_id,
			createdAt: new Date(row.created_at).toISOString(),
			expiresAt: new Date(row.expires_at).toISOString(),
			...(row.verifier_label ? { verifierLabel: row.verifier_label } : {}),
		};

		return {
			challenge,
			verifierTgId: row.verifier_tg_id,
			status,
			attempts: row.attempts,
			...(row.result_json ? { result: JSON.parse(row.result_json) as VerificationResult } : {}),
		};
	}

	incrementChallengeAttempts(id: string): number {
		this.db
			.query("UPDATE challenges SET attempts = attempts + 1 WHERE id = $id AND status = 'pending'")
			.run({ $id: id });
		const row = this.db
			.query<{ attempts: number }, { $id: string }>("SELECT attempts FROM challenges WHERE id = $id")
			.get({ $id: id });
		return row?.attempts ?? 0;
	}

	/**
	 * Atomically consumes a pending, unexpired challenge.
	 * Returns true iff this exact call transitioned status from `pending` -> `verified`.
	 */
	consumeChallenge(id: string, result: VerificationResult, nowMs = Date.now()): boolean {
		const res = this.db
			.query(
				`UPDATE challenges
				 SET status = 'verified', verified_at = $verifiedAt, result_json = $resultJson
				 WHERE id = $id AND status = 'pending' AND expires_at >= $nowMs`,
			)
			.run({
				$id: id,
				$verifiedAt: nowMs,
				$resultJson: JSON.stringify(result),
				$nowMs: nowMs,
			});
		return res.changes === 1;
	}

	getKv(key: string): string | null {
		const row = this.db
			.query<{ value: string }, { $key: string }>("SELECT value FROM kv WHERE key = $key")
			.get({ $key: key });
		return row?.value ?? null;
	}

	setKv(key: string, value: string): void {
		this.db
			.query(
				`INSERT INTO kv (key, value) VALUES ($key, $value)
				 ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
			)
			.run({ $key: key, $value: value });
	}

	isUpdateProcessed(updateId: number): boolean {
		const row = this.db
			.query<{ update_id: number }, { $id: number }>(
				"SELECT update_id FROM bot_updates WHERE update_id = $id",
			)
			.get({ $id: updateId });
		return row !== null;
	}

	/**
	 * Records a Telegram update ID after handling succeeds.
	 */
	markUpdateProcessed(updateId: number, nowSec = Math.floor(Date.now() / 1000)): boolean {
		const res = this.db
			.query("INSERT OR IGNORE INTO bot_updates (update_id, processed_at) VALUES ($id, $now)")
			.run({ $id: updateId, $now: nowSec });
		return res.changes === 1;
	}

	close(): void {
		this.db.close();
	}
}
