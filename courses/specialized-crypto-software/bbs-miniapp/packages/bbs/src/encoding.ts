import { concatBytes } from "@noble/hashes/utils.js";
import type { Serializable, G1Point, G2Point, Proof } from "./types";
import { FR_ORDER, OCTET_POINT_LENGTH, OCTET_SCALAR_LENGTH, PROOF_LEN_FLOOR } from "./constants";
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

export function octetsToSignature(signatureOctets: Uint8Array): {A: G1Point, e: bigint} {
    const FULL_LENGHT = OCTET_POINT_LENGTH + OCTET_SCALAR_LENGTH;
    if (signatureOctets.length !== FULL_LENGHT) {
        throw new Error("Invalid Value: octets don't match the required lenght.")
    }
    const A = bls12_381.G1.Point.fromBytes(
        signatureOctets.subarray(0, OCTET_POINT_LENGTH)
    );
    if (A.is0()) {
      throw new Error("Invalid A: identity point");
    }

    const e = os2ip(signatureOctets.subarray(OCTET_POINT_LENGTH, FULL_LENGHT));

    if (e === 0n || e >= FR_ORDER) {
      throw new Error("Invalid e: scalar is either 0 or bigger than Field order");
    }

    return {A, e};
}

export function proofToOctets(proof: Proof):Uint8Array {
    return serialize([
        proof.Abar, proof.Bbar, proof.D,
        proof.eHat, proof.r1Hat, proof.r3Hat,
        ...proof.commitments, proof.c,
    ]);
}

export function octetsToProof(proofOctets: Uint8Array): Proof {
    if (
        proofOctets.length < PROOF_LEN_FLOOR ||
        (proofOctets.length - PROOF_LEN_FLOOR) % OCTET_SCALAR_LENGTH !== 0
    ) {
        throw new RangeError("proofOctets don't have a valid size");
    }



    const points = proofOctets.subarray(
        OCTET_POINT_LENGTH * 0,
        OCTET_POINT_LENGTH * 3,
    )
    const res = proofOctets.subarray(
        OCTET_POINT_LENGTH * 3
    )

    const Abar = bls12_381.G1.Point.fromBytes(points.subarray(OCTET_POINT_LENGTH * 0, OCTET_POINT_LENGTH * 1))
    if (Abar.is0()) {
      throw new Error("Invalid Abar: identity point");
    }
    const Bbar = bls12_381.G1.Point.fromBytes(points.subarray(OCTET_POINT_LENGTH * 1, OCTET_POINT_LENGTH * 2))
    if (Bbar.is0()) {
      throw new Error("Invalid Bbar: identity point");
    }
    const D = bls12_381.G1.Point.fromBytes(points.subarray(OCTET_POINT_LENGTH * 2, OCTET_POINT_LENGTH * 3))
    if (D.is0()) {
      throw new Error("Invalid D: identity point");
    }

    const scalars = Array.from(
      { length: res.length / OCTET_SCALAR_LENGTH },
      (_, i) => {
        const s = os2ip(
          res.subarray(i * OCTET_SCALAR_LENGTH, (i + 1) * OCTET_SCALAR_LENGTH),
        );
        if (s === 0n || s >= FR_ORDER) {
          throw new RangeError("Invalid proof scalar: must be in 1..r-1");
        }
        return s;
      },
    );

    const eHat = scalars[0]!;
    const r1Hat = scalars[1]!;
    const r3Hat = scalars[2]!;
    const commitments = scalars.slice(3,-1)
    const c = scalars[scalars.length - 1]!;

    return {Abar, Bbar, D, eHat, r1Hat, r3Hat, commitments, c};


}
