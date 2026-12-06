import { expect, test } from "bun:test";
import { bls12_381 } from "@noble/curves/bls12-381.js"


test("pairing is bilinear", () => {
     const {G1, G2} = bls12_381 ;
     const g1 = G1.Point.BASE, g2 = G2.Point.BASE
     const lhs = bls12_381.pairing(g1.multiply(3n), g2.multiply(5n));
     const rhs = bls12_381.pairing(g1.multiply(15n), g2);
     expect(bls12_381.fields.Fp12.eql(lhs, rhs)).toBe(true);
});
