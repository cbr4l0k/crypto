import { describe, expect, test } from "bun:test";

/*
 * ====================================================
 * Vectors according to draft-irtf-cfrg-bbs-signatures-15
 * ====================================================
 */

import mockedRng from "./vectors/mockedRng.json";
import { hexToBytes } from "@noble/hashes/utils.js";
import { seededRandomScalars } from "../src/proofs";

describe("Random Scalars", () => {
    test("Seeded random scalars",  () => {
        const seed = hexToBytes(mockedRng.seed);
        const dst = hexToBytes(mockedRng.dst);
        const count = mockedRng.count;
        const mockedScalars = mockedRng.mockedScalars.map((s) => BigInt(`0x${s}`));
        const scalars =  seededRandomScalars(seed,dst,count);

        expect(mockedScalars).toEqual(scalars);
    });
});
