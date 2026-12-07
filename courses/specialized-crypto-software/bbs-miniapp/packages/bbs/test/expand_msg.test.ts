import { expect, test } from "bun:test";
import { sha256, sha512 } from "@noble/hashes/sha2.js"
import { shake256, shake128 } from "@noble/hashes/sha3.js"
import { hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { ExpandMsgXmd, ExpandMsgXof } from "../src/expand_msg.ts";
import type { ExpandMessage } from "../src/types";


test("expand_message accepts chunked message parts", () => {
  const expandLen = 16;
  const b1 = new ExpandMsgXmd(
    sha256,
    [utf8ToBytes("sig"), utf8ToBytes("nature")],
    new Uint8Array(),
    expandLen,
  ).readAll();
  const b2 = new ExpandMsgXmd(
    sha256,
    utf8ToBytes("signature"),
    new Uint8Array(),
    expandLen,
  ).readAll();

  expect(b1).toEqual(b2);
});

/*
    * ==========================
    * Vectors according RFC 9380
    * ==========================
*/

import xmdSha256_38 from "./vectors/expand_message/expand_message_xmd_SHA256_38.json";
import xmdSha256_256 from "./vectors/expand_message/expand_message_xmd_SHA256_256.json";
import xmdSha512_38 from "./vectors/expand_message/expand_message_xmd_SHA512_38.json";
import xofShake128_36 from "./vectors/expand_message/expand_message_xof_SHAKE128_36.json";
import xofShake128_256 from "./vectors/expand_message/expand_message_xof_SHAKE128_256.json";
import xofShake256_36 from "./vectors/expand_message/expand_message_xof_SHAKE256_36.json";

type VectorFile = {
    DST: string;
    hash: string;
    k: number;
    name: string;
    tests: {
        len_in_bytes: string;
        msg: string;
        uniform_bytes: string;
    }[];
};

function runVectorFile(
    file: VectorFile,
    create: (msg: Uint8Array, dst: Uint8Array, len: number, k: number) => ExpandMessage,
): void {
        const dst = utf8ToBytes(file.DST);
        for (const t of file.tests) {
            const msg = utf8ToBytes(t.msg);
            const len = Number(t.len_in_bytes);
            const expected = hexToBytes(t.uniform_bytes);

            expect(create(msg,dst,len,file.k).readAll()).toEqual(expected);
        }
    }

test("expand_message_xmd SHA-256 (short & oversize DST)", () => {
  const xmdSha256 = (msg: Uint8Array, dst: Uint8Array, len: number) =>
    new ExpandMsgXmd(sha256, msg, dst, len);

  runVectorFile(xmdSha256_38, xmdSha256);
  runVectorFile(xmdSha256_256, xmdSha256);
});

test("expand_message_xmd SHA-512", () => {
  runVectorFile(xmdSha512_38, (msg, dst, len) =>
    new ExpandMsgXmd(sha512, msg, dst, len),
  );
});

test("expand_message_xof SHAKE128 (short & oversize DST)", () => {
  const xofShake128 = (
    msg: Uint8Array,
    dst: Uint8Array,
    len: number,
    k: number,
  ) => new ExpandMsgXof(shake128, msg, dst, len, Math.ceil((2 * k) / 8));

  runVectorFile(xofShake128_36, xofShake128);
  runVectorFile(xofShake128_256, xofShake128);
});

test("expand_message_xof SHAKE256", () => {
  runVectorFile(xofShake256_36, (msg, dst, len, k) =>
    new ExpandMsgXof(shake256, msg, dst, len, Math.ceil((2 * k) / 8)),
  );
});
