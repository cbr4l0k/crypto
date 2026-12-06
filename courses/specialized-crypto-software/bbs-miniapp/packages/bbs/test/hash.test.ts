import { expect, test } from "bun:test";
import { utf8ToBytes, hexToBytes } from "@noble/hashes/utils.js";
import { hashToScalar, messagesToScalars } from "../src/hash";

/*
    * ====================================================
    * Vectors according  draft-irtf-cfrg-bbs-signatures-15
    * ====================================================
*/

import M2H from "./vectors/MapMessageToScalarAsHash.json";
import H2S from "./vectors/h2s.json";

const API_ID = utf8ToBytes("BBS_BLS12381G1_XMD:SHA-256_SSWU_RO_H2G_HM2S_");

test(M2H.caseName, () => {
  const messages = M2H.cases.map((c) => hexToBytes(c.message));
  const expected = M2H.cases.map((c) => BigInt(`0x${c.scalar}`));

  expect(messagesToScalars(messages, API_ID)).toEqual(expected);
});

test(H2S.caseName, () => {
    const actual = hashToScalar(hexToBytes(H2S.message), hexToBytes(H2S.dst));
    expect(actual).toEqual(BigInt(`0x${H2S.scalar}`));
})
