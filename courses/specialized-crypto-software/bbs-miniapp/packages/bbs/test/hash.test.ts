import { expect, test } from "bun:test";
import { hexToBytes } from "@noble/hashes/utils.js";
import { API_ID } from "../src/constants";
import { hashToScalar, messagesToScalars } from "../src/hash";

/*
    * ====================================================
    * Vectors according  draft-irtf-cfrg-bbs-signatures-15
    * ====================================================
*/

import M2H from "./vectors/MapMessageToScalarAsHash.json";
import H2S from "./vectors/h2s.json";

test(M2H.caseName, () => {
  const messages = M2H.cases.map((c) => hexToBytes(c.message));
  const expected = M2H.cases.map((c) => BigInt(`0x${c.scalar}`));

  expect(messagesToScalars(messages, API_ID)).toEqual(expected);
});

test(H2S.caseName, () => {
    const actual = hashToScalar(hexToBytes(H2S.message), hexToBytes(H2S.dst));
    expect(actual).toEqual(BigInt(`0x${H2S.scalar}`));
})
