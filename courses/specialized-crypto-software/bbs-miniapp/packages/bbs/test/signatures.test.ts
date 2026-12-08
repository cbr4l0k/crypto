import { describe, expect, test } from "bun:test";
import { bls12_381 } from "@noble/curves/bls12-381.js";
import { bytesToHex, concatBytes, hexToBytes } from "@noble/hashes/utils.js";
import { API_ID, FR_ORDER, OCTET_SCALAR_LENGTH } from "../src/constants";
import { i2osp, octetsToSignature, signatureToOctets } from "../src/encoding";
import { createGenerators, P1 } from "../src/generators";
import { messagesToScalars } from "../src/hash";
import {
  calculateDomain,
  multiExponentiationG1,
  sign,
  verify,
} from "../src/signatures";

/*
 * ====================================================
 * Vectors according to draft-irtf-cfrg-bbs-signatures-15
 * ====================================================
 */

import sig001 from "./vectors/signature/signature001.json";
import sig002 from "./vectors/signature/signature002.json";
import sig003 from "./vectors/signature/signature003.json";
import sig004 from "./vectors/signature/signature004.json";
import sig005 from "./vectors/signature/signature005.json";
import sig006 from "./vectors/signature/signature006.json";
import sig007 from "./vectors/signature/signature007.json";
import sig008 from "./vectors/signature/signature008.json";
import sig009 from "./vectors/signature/signature009.json";
import sig010 from "./vectors/signature/signature010.json";

type SignatureFixture = {
  caseName: string;
  signerKeyPair: {
    secretKey: string;
    publicKey: string;
  };
  header: string;
  messages: string[];
  signature: string;
  result: {
    valid: boolean;
    reason?: string;
  };
  trace: {
    B: string;
    domain: string;
  };
};

const fixtures: SignatureFixture[] = [
  sig001,
  sig002,
  sig003,
  sig004,
  sig005,
  sig006,
  sig007,
  sig008,
  sig009,
  sig010,
];

describe("BBS signature fixtures", () => {
  for (const fixture of fixtures) {
    test(fixture.caseName, () => {
      const sk = BigInt(`0x${fixture.signerKeyPair.secretKey}`);
      const pk = hexToBytes(fixture.signerKeyPair.publicKey);
      const header = hexToBytes(fixture.header);
      const messages = fixture.messages.map((m) => hexToBytes(m));
      const expectedSig = hexToBytes(fixture.signature);

      if (fixture.result.valid) {
        // Check intermediate trace values (domain & B)
        const messageScalars = messagesToScalars(messages, API_ID);
        const generators = createGenerators(messages.length + 1, API_ID);
        const domain = calculateDomain(pk, generators, header, API_ID);
        const B = multiExponentiationG1(
          [P1, ...generators],
          [1n, domain, ...messageScalars],
        );

        expect(domain).toBe(BigInt(`0x${fixture.trace.domain}`));
        expect(bytesToHex(B.toBytes())).toBe(fixture.trace.B);

        // Check exact Sign output & Verify acceptance
        const actualSig = sign(sk, pk, header, messages);
        expect(actualSig).toEqual(expectedSig);
        expect(verify(pk, actualSig, header, messages)).toBe(true);
      } else {
        expect(verify(pk, expectedSig, header, messages)).toBe(false);
      }
    });
  }
});

describe("signature edge cases", () => {
  const sk = BigInt(`0x${sig001.signerKeyPair.secretKey}`);
  const pk = hexToBytes(sig001.signerKeyPair.publicKey);

  test("sign and verify with empty messages and default header", () => {
    const sig = sign(sk, pk);
    expect(verify(pk, sig)).toBe(true);
    expect(verify(pk, sig, new Uint8Array([1]))).toBe(false);
  });

  test("verify rejects tampered, truncated, or malformed signatures", () => {
    const header = hexToBytes(sig001.header);
    const messages = sig001.messages.map((m) => hexToBytes(m));
    const validSig = hexToBytes(sig001.signature);

    // Flip a bit in e
    const flippedE = validSig.slice();
    flippedE[flippedE.length - 1] = flippedE[flippedE.length - 1]! ^ 1;
    expect(verify(pk, flippedE, header, messages)).toBe(false);

    // Truncated signature
    expect(verify(pk, validSig.subarray(0, 79), header, messages)).toBe(false);

    // Identity point A with valid e
    const zeroASig = concatBytes(
      bls12_381.G1.Point.ZERO.toBytes(),
      i2osp(1n, OCTET_SCALAR_LENGTH),
    );
    expect(verify(pk, zeroASig, header, messages)).toBe(false);

    // e = 0
    const zeroESig = concatBytes(
      bls12_381.G1.Point.BASE.toBytes(),
      i2osp(0n, OCTET_SCALAR_LENGTH),
    );
    expect(verify(pk, zeroESig, header, messages)).toBe(false);

    // e = r (out of range)
    const overflowESig = concatBytes(
      bls12_381.G1.Point.BASE.toBytes(),
      i2osp(FR_ORDER, OCTET_SCALAR_LENGTH),
    );
    expect(verify(pk, overflowESig, header, messages)).toBe(false);
  });

  test("signatureToOctets and octetsToSignature round-trip", () => {
    const sigBytes = hexToBytes(sig001.signature);
    const { A, e } = octetsToSignature(sigBytes);
    expect(signatureToOctets(A, e)).toEqual(sigBytes);
  });
});
