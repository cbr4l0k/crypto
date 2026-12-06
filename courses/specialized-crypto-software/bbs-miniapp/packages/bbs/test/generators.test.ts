import { expect, test } from "bun:test";
import { bytesToHex } from "@noble/hashes/utils.js";
import { API_ID } from "../src/constants";
import { createGenerators, P1 } from "../src/generators";

/*
 * ====================================================
 * Vectors according to draft-irtf-cfrg-bbs-signatures
 * ====================================================
 */

import generatorsFixture from "./vectors/generators.json";

test("P1 matches ciphersuite fixture", () => {
  expect(bytesToHex(P1.toBytes())).toBe(generatorsFixture.P1);
});

test("createGenerators matches Q1 and MsgGenerators fixtures", () => {
  const expected = [generatorsFixture.Q1, ...generatorsFixture.MsgGenerators];
  const actual = createGenerators(expected.length, API_ID).map((pt) =>
    bytesToHex(pt.toBytes()),
  );

  expect(actual).toEqual(expected);
});

test("createGenerators handles zero and rejects invalid counts", () => {
  expect(createGenerators(0, API_ID)).toEqual([]);
  expect(() => createGenerators(-1, API_ID)).toThrow(RangeError);
  expect(() => createGenerators(1.5, API_ID)).toThrow(RangeError);
});
