import { bls12_381 } from "@noble/curves/bls12-381.js";
import { CIPHERSUITE_ID, DST_SUFFIX, FR_ORDER, OCTET_SCALAR_LENGTH } from "./constants";
import { concatBytes } from "@noble/hashes/utils.js";
import { i2osp } from "./encoding";
import { hashToScalar } from "./hash";

export type G2Point = typeof bls12_381.G2.Point.BASE;

export function keyGen(
    keyMaterial: Uint8Array,
    keyInfo: Uint8Array = new Uint8Array(),
    keyDst: Uint8Array = concatBytes(CIPHERSUITE_ID, DST_SUFFIX.KEYGEN_DST),
): bigint {
        if (keyMaterial.length < OCTET_SCALAR_LENGTH) {
            throw new RangeError("keyMaterial should be >= 32");
        }
        if (keyInfo.length > 0xffff) {
            throw new RangeError(`keyInfo should be < ${0xffff}`);
        }

        const deriveInput = [keyMaterial, i2osp(BigInt(keyInfo.length), 2), keyInfo];
        const sk = hashToScalar(deriveInput, keyDst);
        if (sk === 0n) {
            throw new Error("Invalid SK: Sk === 0")
        }
        return sk;
}

export function skToPk(sk: bigint): Uint8Array {
    if (sk <= 0n || sk >= FR_ORDER) {
        throw new RangeError(`SK=${sk} should be between 0..${FR_ORDER}}`);
    }
    const W = bls12_381.G2.Point.BASE.multiply(sk);
    return W.toBytes();
}

export function octetsToPubkey(
    pk: Uint8Array
): G2Point {
    // Noble's v2 fromBytes checks if it's a valid point in G2.
    const W = bls12_381.G2.Point.fromBytes(pk);
    if (W.is0()) {
      throw new Error("Invalid public key: identity point");
    }
    return W;
}
