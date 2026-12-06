import { bls12_381 } from "@noble/curves/bls12-381.js";
import { DST_SUFFIX, EXPAND_LEN, API_ID } from "./constants";
import { concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { ExpandMsgXmd } from "./expand_msg";
import { sha256 } from "@noble/hashes/sha2.js";
import { i2osp } from "./encoding";

export type G1Point = typeof bls12_381.G1.Point.BASE;

function generatePoints(
  count: number,
  seedDst: Uint8Array,
  generatorDst: Uint8Array,
  generatorSeed: Uint8Array,
): G1Point[] {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError("count must be a non-negative integer");
  }

  let v = new ExpandMsgXmd(sha256, generatorSeed, seedDst, EXPAND_LEN).readAll();
  const generators: G1Point[] = [];

  for (let i = 1; i <= count; i++) {
    v = new ExpandMsgXmd(
      sha256,
      [v, i2osp(BigInt(i), 8)],
      seedDst,
      EXPAND_LEN,
    ).readAll();
    generators.push(bls12_381.G1.hashToCurve(v, { DST: generatorDst }));
  }

  return generators;
}

export function createGenerators(
  count: number,
  apiId: Uint8Array = new Uint8Array(),
): G1Point[] {
  const seedDst = concatBytes(apiId, DST_SUFFIX.SIG_GENERATOR_SEED);
  const generatorDst = concatBytes(apiId, DST_SUFFIX.SIG_GENERATOR_DST);
  const generatorSeed = concatBytes(apiId, DST_SUFFIX.MESSAGE_GENERATOR_SEED);
  return generatePoints(count, seedDst, generatorDst, generatorSeed);
}

export const P1: G1Point = generatePoints(
  1,
  concatBytes(API_ID, DST_SUFFIX.SIG_GENERATOR_SEED),
  concatBytes(API_ID, DST_SUFFIX.SIG_GENERATOR_DST),
  concatBytes(API_ID, DST_SUFFIX.BP_MESSAGE_GENERATOR_SEED),
)[0]!;
