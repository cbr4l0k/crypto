import { concatBytes } from "@noble/hashes/utils.js";
import type { Serializable, G1Point, G2Point } from "./types";
import { FR_ORDER, OCTET_POINT_LENGTH, OCTET_SCALAR_LENGTH } from "./constants";
import { bls12_381 } from "@noble/curves/bls12-381.js";

export function i2osp(x: bigint, xLen: number): Uint8Array {
    /*
     * According to the [rfc8017](https://datatracker.ietf.org/doc/html/rfc8017#section-4.1) specification:
     *
     * I2OSP converts a nonnegative integer to an octet string of a
     * specifified length.
     *
     * Input:
     *  x        Nonnegative integer to be converted
     *  xLen     Intended lengh
     * Output:
     *  X       Corresponding octet string of lenght xLen
     * Error:   "integer too large"
    */
    if (x >= 256n ** BigInt(xLen) || x < 0n) {
        throw new RangeError("integer too large");
    }

    let X: Uint8Array = new Uint8Array(xLen);

    for (let i = xLen - 1; i >= 0; i--) {
        X[i] = Number(x & 0xffn);
        x >>= 8n;
    }
    return X;
};

export function os2ip (X: Uint8Array): bigint {
    /*
     * According to the [rfc8017](https://datatracker.ietf.org/doc/html/rfc8017#section-4.1) specification:
     *
     * OS2IP converts an octet string to a nonnegative integer
     *
     * Input:
     *  X       Octet string to be converted
     * Output:
     *  x       Corresponding nonnegative integer
    */
    let x: bigint = 0n;
    for (const b of X) {
        x = (x << 8n) + BigInt(b);
    }
    return x;

}

export function serialize(items: Serializable[]): Uint8Array {
    return concatBytes(
        ...items.map((val) => {
            switch (true) {
                case typeof val === "bigint":
                    if (val < 0n || val >= FR_ORDER) {
                        throw new RangeError(`invalid value inside items, bigint values should be between 0..${FR_ORDER}`);
                    }
                    return i2osp(val, OCTET_SCALAR_LENGTH);
                case typeof val === "number":
                    if (!Number.isSafeInteger(val) || val < 0) {
                        throw new RangeError(`invalid value inside items, number values should be safe integers and higher than zero.`);
                    }
                    return i2osp(BigInt(val), 8);
                default:
                    return val.toBytes()
            }
        })
    )

}

export function signatureToOctets(A: G1Point, e: bigint): Uint8Array {
    return serialize([A, e]);
}

export function octetsToSignature(bytes: Uint8Array): {A: G1Point, e: bigint} {
    const FULL_LENGHT = OCTET_POINT_LENGTH + OCTET_SCALAR_LENGTH;
    if (bytes.length !== FULL_LENGHT) {
        throw new Error("Invalid Value: octets don't match the required lenght.")
    }
    const A = bls12_381.G1.Point.fromBytes(
        bytes.subarray(0, OCTET_POINT_LENGTH)
    );
    if (A.is0()) {
      throw new Error("Invalid A: identity point");
    }

    const e = os2ip(bytes.subarray(OCTET_POINT_LENGTH, FULL_LENGHT));

    if (e === 0n || e >= FR_ORDER) {
      throw new Error("Invalid e: scalar is either 0 or bigger than Field order");
    }

    return {A, e};
}
