import { bls12_381 } from "@noble/curves/bls12-381.js";
import type { G1Point } from "./types";
import { DST_SUFFIX, U64_MAX } from "./constants";
import { i2osp, serialize, signatureToOctets } from "./encoding";
import { concatBytes } from "@noble/hashes/utils.js";
import { hashToScalar } from "./hash";
import { P1 } from "./generators";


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
