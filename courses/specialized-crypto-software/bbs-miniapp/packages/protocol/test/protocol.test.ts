import { describe, expect, test } from "bun:test";
import { keyGen, sign, skToPk } from "@me/bbs";
import {
	ATTRIBUTE_COUNT,
	type AttributeValues,
	canSatisfyChallenge,
	type Challenge,
	createOfflineChallenge,
	type Credential,
	decodeQr,
	encodeAllMessages,
	encodeCredentialHeader,
	encodeOfflineChallengeQr,
	encodeOfflinePresentationQr,
	encodeOnlineChallengeLink,
	fromBase64Url,
	type IssuerInfo,
	isPolicyId,
	parseLaunchParams,
	present,
	QR_MAX_BYTES,
	SCHEMA_ID,
	toBase64Url,
	utf8ToBytes,
	verifyCredential,
	verifyPresentation,
} from "../src/index";

function makeTestIssuer() {
	const seed = new Uint8Array(32);
	seed.fill(0x42);
	const sk = keyGen(seed, utf8ToBytes(SCHEMA_ID));
	const pk = skToPk(sk);
	const keyId = "test-key-01";
	const header = encodeCredentialHeader(SCHEMA_ID, keyId);
	const issuer: IssuerInfo = {
		schemaId: SCHEMA_ID,
		keyId,
		publicKey: toBase64Url(pk),
		publicKeyFingerprint: "aa:bb:cc:dd",
		header: toBase64Url(header),
		botUsername: "bbs_demo_bot",
		miniAppShortName: "pass",
		devAuthEnabled: true,
	};
	return { sk, pk, header, issuer };
}

function issueTestCredential(
	sk: bigint,
	pk: Uint8Array,
	issuer: IssuerInfo,
	overrides: Partial<AttributeValues> = {},
): Credential {
	const values: AttributeValues = {
		first_name: "Ada",
		username: "ada_lovelace",
		is_premium: "true",
		language: "en",
		tier: "speaker",
		age_over_18: "true",
		valid_until: "2099-12-31",
		...overrides,
	};
	const header = encodeCredentialHeader(SCHEMA_ID, issuer.keyId);
	const messages = encodeAllMessages(values);
	const sig = sign(sk, pk, header, messages);
	return {
		v: 1,
		schemaId: SCHEMA_ID,
		keyId: issuer.keyId,
		signature: toBase64Url(sig),
		values,
		issuedAt: "2026-12-10T00:00:00.000Z",
	};
}

describe("@me/protocol", () => {
	test("issue -> verifyCredential -> selective present -> verifyPresentation round-trip", () => {
		const { sk, pk, issuer } = makeTestIssuer();
		const cred = issueTestCredential(sk, pk, issuer);

		expect(verifyCredential(issuer, cred)).toBe(true);

		const challenge = createOfflineChallenge(issuer, "premium", {
			verifierLabel: "VIP Lounge",
		});

		const presentation = present(issuer, cred, challenge, ["is_premium", "valid_until"]);
		const outcome = verifyPresentation(issuer, challenge, presentation);

		expect(outcome.ok).toBe(true);
		if (outcome.ok) {
			expect(outcome.result.disclosed).toEqual({
				is_premium: "true",
				valid_until: "2099-12-31",
			});
			expect(outcome.result.disclosedCount).toBe(2);
			expect(outcome.result.undisclosedCount).toBe(ATTRIBUTE_COUNT - 2);
			expect(outcome.result.proofBytes).toBe(272 + 32 * (ATTRIBUTE_COUNT - 2));
			expect(outcome.result.hiddenKeys).toContain("first_name");
			expect(outcome.result.hiddenKeys).toContain("username");
		}
	});

	test("two presentations of the same credential have different proof bytes (randomization/unlinkability)", () => {
		const { sk, pk, issuer } = makeTestIssuer();
		const cred = issueTestCredential(sk, pk, issuer);
		const challenge = createOfflineChallenge(issuer, "adult");

		const p1 = present(issuer, cred, challenge, ["age_over_18", "valid_until"]);
		const p2 = present(issuer, cred, challenge, ["age_over_18", "valid_until"]);

		expect(p1.proof).not.toBe(p2.proof);
		expect(verifyPresentation(issuer, challenge, p1).ok).toBe(true);
		expect(verifyPresentation(issuer, challenge, p2).ok).toBe(true);
	});

	test("tampering with disclosed value, proof bytes, nonce, or audience fails verification", () => {
		const { sk, pk, issuer } = makeTestIssuer();
		const cred = issueTestCredential(sk, pk, issuer);
		const challenge = createOfflineChallenge(issuer, "speaker-door");
		const presentation = present(issuer, cred, challenge, ["tier", "valid_until"]);

		// Tampered disclosed value
		const badValue = {
			...presentation,
			disclosed: presentation.disclosed.map((d) =>
				d.index === 4 ? { ...d, value: "organizer" } : d,
			),
		};
		const r1 = verifyPresentation(issuer, challenge, badValue);
		expect(r1.ok).toBe(false);
		if (!r1.ok) expect(r1.code).toBe("INVALID_PROOF");

		// Tampered proof byte
		const rawProof = fromBase64Url(presentation.proof);
		rawProof[rawProof.length - 1] = (rawProof[rawProof.length - 1]! ^ 0xff) & 0xff;
		const badProof = { ...presentation, proof: toBase64Url(rawProof) };
		const r2 = verifyPresentation(issuer, challenge, badProof);
		expect(r2.ok).toBe(false);
		if (!r2.ok) expect(r2.code).toBe("INVALID_PROOF");

		// Different nonce (cross-challenge replay)
		const otherNonceChallenge: Challenge = {
			...challenge,
			nonce: toBase64Url(new Uint8Array(32).fill(7)),
		};
		const r3 = verifyPresentation(issuer, otherNonceChallenge, presentation);
		expect(r3.ok).toBe(false);
		if (!r3.ok) expect(r3.code).toBe("INVALID_PROOF");

		// Different audience (relay attack)
		const otherAudienceChallenge: Challenge = {
			...challenge,
			audience: "attacker-verifier",
		};
		const r4 = verifyPresentation(issuer, otherAudienceChallenge, presentation);
		expect(r4.ok).toBe(false);
		if (!r4.ok) expect(r4.code).toBe("INVALID_PROOF");
	});

	test("enforces policy requirements, value constraints, and expiration dates", () => {
		const { sk, pk, issuer } = makeTestIssuer();

		// Non-premium user trying to satisfy premium policy
		const nonPremiumCred = issueTestCredential(sk, pk, issuer, { is_premium: "false" });
		const premiumChallenge = createOfflineChallenge(issuer, "premium");
		const p1 = present(issuer, nonPremiumCred, premiumChallenge, ["is_premium", "valid_until"]);
		const r1 = verifyPresentation(issuer, premiumChallenge, p1);
		expect(r1.ok).toBe(false);
		if (!r1.ok) expect(r1.code).toBe("POLICY_NOT_SATISFIED");

		// Missing required attribute
		const cred = issueTestCredential(sk, pk, issuer);
		const p2 = present(issuer, cred, premiumChallenge, ["valid_until"]);
		const r2 = verifyPresentation(issuer, premiumChallenge, p2);
		expect(r2.ok).toBe(false);
		if (!r2.ok) expect(r2.code).toBe("POLICY_NOT_SATISFIED");

		// Expired credential
		const expiredCred = issueTestCredential(sk, pk, issuer, { valid_until: "2020-01-01" });
		const p3 = present(issuer, expiredCred, premiumChallenge, ["is_premium", "valid_until"]);
		const r3 = verifyPresentation(issuer, premiumChallenge, p3);
		expect(r3.ok).toBe(false);
		if (!r3.ok) expect(r3.code).toBe("CREDENTIAL_EXPIRED");

		// Expired challenge
		const expiredChallenge: Challenge = {
			...premiumChallenge,
			expiresAt: "2020-01-01T00:00:00.000Z",
		};
		const p4 = present(issuer, cred, expiredChallenge, ["is_premium", "valid_until"]);
		const r4 = verifyPresentation(issuer, expiredChallenge, p4);
		expect(r4.ok).toBe(false);
		if (!r4.ok) expect(r4.code).toBe("CHALLENGE_EXPIRED");
	});

	test("QR codecs round-trip online links, offline challenges, and offline presentations within size budget", () => {
		const { sk, pk, issuer } = makeTestIssuer();
		const cred = issueTestCredential(sk, pk, issuer);

		// Online deep link
		const link = encodeOnlineChallengeLink("abc123456789", "bbs_demo_bot", "pass");
		expect(link).toBe("https://t.me/bbs_demo_bot/pass?startapp=v_abc123456789");
		expect(decodeQr(link)).toEqual({ kind: "challenge-link", challengeId: "abc123456789" });

		// Offline challenge + presentation
		const ch = createOfflineChallenge(issuer, "premium", { verifierLabel: "Door 1" });
		const chQr = encodeOfflineChallengeQr(ch);
		expect(utf8ToBytes(chQr).length).toBeLessThan(QR_MAX_BYTES);
		const decodedCh = decodeQr(chQr);
		expect(decodedCh?.kind).toBe("offline-challenge");
		if (decodedCh?.kind === "offline-challenge") {
			expect(decodedCh.challenge.id).toBe(ch.id);
			expect(decodedCh.challenge.nonce).toBe(ch.nonce);

			const pres = present(issuer, cred, decodedCh.challenge, ["is_premium", "valid_until"]);
			const presQr = encodeOfflinePresentationQr(pres);
			expect(utf8ToBytes(presQr).length).toBeLessThan(1000);

			const decodedPres = decodeQr(presQr);
			expect(decodedPres?.kind).toBe("offline-presentation");
			if (decodedPres?.kind === "offline-presentation") {
				const verified = verifyPresentation(issuer, decodedCh.challenge, decodedPres.presentation);
				expect(verified.ok).toBe(true);
			}
		}
	});

	test("guards reject prototype keys and launch params / policy pre-checks work", () => {
		expect(isPolicyId("constructor")).toBe(false);
		expect(isPolicyId("toString")).toBe(false);
		expect(isPolicyId("premium")).toBe(true);

		expect(parseLaunchParams("?mode=verify&c=abc123456789")).toEqual({
			screen: "verify",
			challengeId: "abc123456789",
		});
		expect(parseLaunchParams("", "v_abc123456789")).toEqual({
			screen: "present",
			challengeId: "abc123456789",
		});
		expect(parseLaunchParams("")).toEqual({ screen: "wallet" });

		const { sk, pk, issuer } = makeTestIssuer();
		const memberCred = issueTestCredential(sk, pk, issuer, { tier: "member" });
		const speakerChallenge = createOfflineChallenge(issuer, "speaker-door");
		expect(canSatisfyChallenge(memberCred, speakerChallenge).ok).toBe(false);
	});
});
