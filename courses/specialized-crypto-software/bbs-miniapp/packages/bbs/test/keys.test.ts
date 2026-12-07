import { expect, test } from "bun:test";
import { bls12_381 } from "@noble/curves/bls12-381.js";
import { hexToBytes } from "@noble/hashes/utils.js";
import { FR_ORDER } from "../src/constants";
import { keyGen, octetsToPubkey, skToPk } from "../src/keys";

/*
 * ====================================================
 * Vectors according to draft-irtf-cfrg-bbs-signatures-15
 * ====================================================
 */

import KeyPair from "./vectors/keypair.json";

const keyMaterial = hexToBytes(KeyPair.keyMaterial);
const keyInfo = hexToBytes(KeyPair.keyInfo);
const keyDst = hexToBytes(KeyPair.keyDst);
const secretKey = BigInt("0x" + KeyPair.keyPair.secretKey);
const publicKey = hexToBytes(KeyPair.keyPair.publicKey);

test("keyGen matches secretKey fixture", () => {
  expect(keyGen(keyMaterial, keyInfo, keyDst)).toBe(secretKey);
});

test("keyGen rejects short keyMaterial and oversize keyInfo", () => {
  expect(() => keyGen(new Uint8Array(31))).toThrow(RangeError);
  expect(() => keyGen(new Uint8Array(32), new Uint8Array(0x10000))).toThrow(
    RangeError,
  );
  // Boundary lengths should succeed
  const sk = keyGen(new Uint8Array(32));
  expect(sk > 0n && sk < FR_ORDER).toBe(true);
});

test("skToPk matches publicKey fixture", () => {
  expect(skToPk(secretKey)).toEqual(publicKey);
});

test("skToPk rejects out-of-range secret keys", () => {
  expect(() => skToPk(0n)).toThrow(RangeError);
  expect(() => skToPk(-1n)).toThrow(RangeError);
  expect(() => skToPk(FR_ORDER)).toThrow(RangeError);
  expect(() => skToPk(FR_ORDER + 1n)).toThrow(RangeError);
});

test("octetsToPubkey round-trips a valid public key", () => {
  expect(octetsToPubkey(publicKey).toBytes()).toEqual(publicKey);
});

test("octetsToPubkey rejects identity point and malformed bytes", () => {
  expect(() => octetsToPubkey(bls12_381.G2.Point.ZERO.toBytes())).toThrow();
  expect(() => octetsToPubkey(new Uint8Array(96))).toThrow();
  expect(() => octetsToPubkey(new Uint8Array(48))).toThrow();
});
