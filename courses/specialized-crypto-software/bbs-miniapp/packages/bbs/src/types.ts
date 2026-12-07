import type { bls12_381 } from "@noble/curves/bls12-381.js";

export type G1Point = typeof bls12_381.G1.Point.BASE;
export type G2Point = typeof bls12_381.G2.Point.BASE;

export type MessageInput = Uint8Array | Iterable<Uint8Array>;

export interface ExpandMessage {
  readInto(output: Uint8Array): number;
  remain(): number;
  readAll(): Uint8Array;
}

export type Serializable = G1Point | G2Point | bigint | number;
