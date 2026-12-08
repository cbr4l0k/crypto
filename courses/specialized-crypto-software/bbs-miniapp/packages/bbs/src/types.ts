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

export type RandomScalarsFn = (count: number) => bigint[];

// Simplify proof by assigning it a type
// From: https://datatracker.ietf.org/doc/html/draft-irtf-cfrg-bbs-signatures#name-proof-finalization
export type Proof = {
    Abar: G1Point;
    Bbar: G1Point;
    D: G1Point;
    eHat: bigint;
    r1Hat: bigint;
    r3Hat: bigint;
    commitments: bigint[];   // m^_j1, ..., m^_jU (one per undisclosed message)
    c: bigint;              // Fiat-Shamir challenge
};

export type ProofInitRes = {
  Abar: G1Point;
  Bbar: G1Point;
  D: G1Point;
  T1: G1Point;
  T2: G1Point;
  domain: bigint;
  L: number;
  disclosedIndexes: number[];
  disclosedMessages: bigint[];
  // Present only on the prover side (ProofInit -> ProofFinalize):
  e?: bigint;
  undisclosedMessages?: bigint[];
  randomScalars?: bigint[];
};
