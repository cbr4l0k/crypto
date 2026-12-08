import { bls12_381 } from "@noble/curves/bls12-381.js";
import type { G1Point } from "./types";
import { API_ID, DST_SUFFIX, U64_MAX } from "./constants";
import { i2osp, octetsToSignature, serialize, signatureToOctets } from "./encoding";
import { concatBytes } from "@noble/hashes/utils.js";
import { hashToScalar, messagesToScalars } from "./hash";
import { createGenerators, P1 } from "./generators";
import { octetsToPubkey } from "./keys";


export function multiExponentiationG1(points: G1Point[], scalars: bigint[]): G1Point {
    if (points.length !== scalars.length) {
        throw new Error("Size of both arrays don't match.")
    }
    let acc = bls12_381.G1.Point.ZERO;

    points.forEach((P, i) => {
        const s = bls12_381.fields.Fr.create(scalars[i]!);
        if (s === 0n) return;
        acc = acc.add(P.multiply(s))
    })

    return acc;

}

export function calculateDomain(
    pk: Uint8Array,
    generators: G1Point[],
    header: Uint8Array = new Uint8Array(),
    apiId: Uint8Array = new Uint8Array(),
): bigint {
        const L = generators.length - 1;
        if (header.length > U64_MAX || header.length < 0) {
            throw new RangeError("Header should be smaller than 2^64 - 1 and bigger than 0");
        }
        if (L < 0 || L > U64_MAX) {
            throw new RangeError("Way too many generator points, or non at all.");
        }
        const domArray = [L, ...generators];
        const domOcts = concatBytes(serialize(domArray), apiId);
        const domInput = concatBytes(
            pk,
            domOcts,
            i2osp(BigInt(header.length), 8),
            header
        );
        const hashToScalarDst = concatBytes(apiId, DST_SUFFIX.HASH_TO_SCALAR);
        return hashToScalar(domInput, hashToScalarDst);
}

export function coreSign(
    sk: bigint,
    pk: Uint8Array,
    generators: G1Point[],
    header: Uint8Array = new Uint8Array(),
    messages: bigint[] = [],
    apiId: Uint8Array = new Uint8Array(),
): Uint8Array {
    const hashToScalarDst = concatBytes(apiId, DST_SUFFIX.HASH_TO_SCALAR);
    const domain = calculateDomain(pk, generators, header, apiId);
    const e = hashToScalar(serialize([sk, ...messages, domain]) ,hashToScalarDst);
    const B = multiExponentiationG1([P1, ...generators], [1n, domain, ...messages]);

    const { Fr } = bls12_381.fields;
    const denominator = Fr.add(sk, e);

    if (denominator === 0n || e === 0n) {
        throw new Error("Neither the denominator nor e can be equal to 0.")
    }

    const A = B.multiply(Fr.inv(denominator));

    if (A.is0()) {
      throw new Error("Invalid A: identity point");
    }

    return signatureToOctets(A, e);
}

export function coreVerify(
  pk: Uint8Array,
  signature: Uint8Array,
  generators: G1Point[],
  header: Uint8Array = new Uint8Array(),
  messages: bigint[] = [],
  apiId: Uint8Array = new Uint8Array(),
): boolean {
    try {
        // Deserialization
        const {A, e} = octetsToSignature(signature);
        const W = octetsToPubkey(pk);

        // Procedure
        const domain = calculateDomain(pk, generators, header, apiId);
        const B = multiExponentiationG1([P1,...generators], [1n, domain, ...messages]);

        const diff = A.multiply(e).subtract(B);
        if (diff.is0()) {
          throw new Error("Invalid diff: identity point");
        }
        const { Fp12 } = bls12_381.fields;
        const lhs = Fp12.mul(
        bls12_381.pairing(A, W),
        bls12_381.pairing(diff, bls12_381.G2.Point.BASE)
        );
        if (!Fp12.eql(lhs, Fp12.ONE)) {
        throw new Error("Invalid signature")
        }
    } catch {
        return false;
    }
        return true;
}

export function sign(
    sk: bigint,
    pk: Uint8Array,
    header: Uint8Array = new Uint8Array(),
    messages: Uint8Array[] = [],
): Uint8Array {
    const messageScalars = messagesToScalars(messages, API_ID);
    const generators = createGenerators(messages.length + 1, API_ID);
    const signature = coreSign(sk, pk, generators, header, messageScalars, API_ID);

    // coreSign checks if signature is valid 😄
    return signature;
}

export function verify(
    pk: Uint8Array,
    signature: Uint8Array,
    header: Uint8Array = new Uint8Array(),
    messages: Uint8Array[] = [],
): boolean {
    try {
        const messageScalars = messagesToScalars(messages, API_ID);
        const generators = createGenerators(messages.length + 1, API_ID);
        const result = coreVerify(pk, signature, generators, header, messageScalars, API_ID);
        return result;
    } catch {
        return false;
    }
}
