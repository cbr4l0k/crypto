import { describe, expect, test } from "bun:test";
import { hexToBytes } from "@noble/hashes/utils.js";
import { octetsToProof, proofToOctets } from "../src/encoding";
import { proofGen, proofVerify, seededRandomScalars } from "../src/proofs";
import type { RandomScalarsFn } from "../src/types";

/*
 * ====================================================
 * Vectors according to draft-irtf-cfrg-bbs-signatures-15
 * ====================================================
 */

import mockedRng from "./vectors/mockedRng.json";
import proof001 from "./vectors/proof/proof001.json";
import proof002 from "./vectors/proof/proof002.json";
import proof003 from "./vectors/proof/proof003.json";
import proof004 from "./vectors/proof/proof004.json";
import proof005 from "./vectors/proof/proof005.json";
import proof006 from "./vectors/proof/proof006.json";
import proof007 from "./vectors/proof/proof007.json";
import proof008 from "./vectors/proof/proof008.json";
import proof009 from "./vectors/proof/proof009.json";
import proof010 from "./vectors/proof/proof010.json";
import proof011 from "./vectors/proof/proof011.json";
import proof012 from "./vectors/proof/proof012.json";
import proof013 from "./vectors/proof/proof013.json";
import proof014 from "./vectors/proof/proof014.json";
import proof015 from "./vectors/proof/proof015.json";

type ProofFixture = {
  caseName: string;
  signerPublicKey: string;
  signature: string;
  header: string;
  presentationHeader: string;
  messages: string[];
  disclosedIndexes: number[];
  proof: string;
  result: {
    valid: boolean;
    reason?: string;
  };
};

const proofFixtures: ProofFixture[] = [
  proof001,
  proof002,
  proof003,
  proof004,
  proof005,
  proof006,
  proof007,
  proof008,
  proof009,
  proof010,
  proof011,
  proof012,
  proof013,
  proof014,
  proof015,
];

const mockSeed = hexToBytes(mockedRng.seed);
const mockDst = hexToBytes(mockedRng.dst);
const mockRng: RandomScalarsFn = (count) =>
  seededRandomScalars(mockSeed, mockDst, count);

describe("Random Scalars", () => {
  test("Seeded random scalars match mockedRng.json", () => {
    const expected = mockedRng.mockedScalars.map((s) => BigInt(`0x${s}`));
    const actual = seededRandomScalars(mockSeed, mockDst, mockedRng.count);
    expect(actual).toEqual(expected);
  });
});

describe("BBS proof fixtures", () => {
  for (const fixture of proofFixtures) {
    test(fixture.caseName, () => {
      const pk = hexToBytes(fixture.signerPublicKey);
      const signature = hexToBytes(fixture.signature);
      const header = hexToBytes(fixture.header);
      const ph = hexToBytes(fixture.presentationHeader);
      const messages = fixture.messages.map((m) => hexToBytes(m));
      const disclosedIndexes = fixture.disclosedIndexes;
      const disclosedMessages = disclosedIndexes.map((idx) => messages[idx]!);
      const expectedProof = hexToBytes(fixture.proof);

      if (fixture.result.valid) {
        const actualProof = proofGen(
          pk,
          signature,
          header,
          ph,
          messages,
          disclosedIndexes,
          mockRng,
        );
        expect(actualProof).toEqual(expectedProof);
        expect(
          proofVerify(
            pk,
            actualProof,
            header,
            ph,
            disclosedMessages,
            disclosedIndexes,
          ),
        ).toBe(true);
      } else {
        expect(
          proofVerify(
            pk,
            expectedProof,
            header,
            ph,
            disclosedMessages,
            disclosedIndexes,
          ),
        ).toBe(false);
      }
    });
  }
});

describe("proof edge cases", () => {
  const pk = hexToBytes(proof003.signerPublicKey);
  const signature = hexToBytes(proof003.signature);
  const header = hexToBytes(proof003.header);
  const ph = hexToBytes(proof003.presentationHeader);
  const messages = proof003.messages.map((m) => hexToBytes(m));

  test("proofGen with real randomness is unlinkable and verifies", () => {
    const disclosedIndexes = [0, 3, 9];
    const disclosedMessages = disclosedIndexes.map((idx) => messages[idx]!);

    const p1 = proofGen(pk, signature, header, ph, messages, disclosedIndexes);
    const p2 = proofGen(pk, signature, header, ph, messages, disclosedIndexes);

    expect(p1).not.toEqual(p2);
    expect(
      proofVerify(pk, p1, header, ph, disclosedMessages, disclosedIndexes),
    ).toBe(true);
    expect(
      proofVerify(pk, p2, header, ph, disclosedMessages, disclosedIndexes),
    ).toBe(true);
  });

  test("proof with zero disclosed messages verifies", () => {
    const proof = proofGen(pk, signature, header, ph, messages, []);
    expect(proofVerify(pk, proof, header, ph, [], [])).toBe(true);
  });

  test("proofToOctets and octetsToProof round-trip", () => {
    const proofBytes = hexToBytes(proof003.proof);
    const decoded = octetsToProof(proofBytes);
    expect(proofToOctets(decoded)).toEqual(proofBytes);
  });

  test("proofVerify rejects tampered, truncated, and trailing-byte proofs", () => {
    const proofBytes = hexToBytes(proof003.proof);
    const disclosedIndexes = proof003.disclosedIndexes;
    const disclosedMessages = disclosedIndexes.map((idx) => messages[idx]!);

    // Flip a bit in the challenge
    const tampered = proofBytes.slice();
    tampered[tampered.length - 1] = tampered[tampered.length - 1]! ^ 1;
    expect(
      proofVerify(pk, tampered, header, ph, disclosedMessages, disclosedIndexes),
    ).toBe(false);

    // Truncated below floor
    expect(
      proofVerify(
        pk,
        proofBytes.subarray(0, 100),
        header,
        ph,
        disclosedMessages,
        disclosedIndexes,
      ),
    ).toBe(false);

    // Non-aligned trailing byte
    const withExtraByte = new Uint8Array(proofBytes.length + 1);
    withExtraByte.set(proofBytes);
    expect(
      proofVerify(
        pk,
        withExtraByte,
        header,
        ph,
        disclosedMessages,
        disclosedIndexes,
      ),
    ).toBe(false);
  });
});
