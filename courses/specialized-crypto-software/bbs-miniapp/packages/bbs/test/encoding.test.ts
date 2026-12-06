import { describe, expect, test } from "bun:test";
import { i2osp, os2ip } from "../src/encoding";

describe("i2osp", () => {
    test("encodes big-endian, left-padded to xLen", () => {
        expect(i2osp(0n, 1)).toEqual(new Uint8Array([0x00]));
        expect(i2osp(258n, 2)).toEqual(new Uint8Array([0x01, 0x02]));
        expect(i2osp(258n, 4)).toEqual(new Uint8Array([0x00, 0x00, 0x01, 0x02]));
    });

    test("accepts the largest value that fits", () => {
        expect(i2osp(255n, 1)).toEqual(new Uint8Array([0xff]));
    });

    test("throws when the integer does not fit", () => {
        expect(() => i2osp(256n, 1)).toThrow(RangeError);
    });
});

describe("os2ip", () => {
    test("decodes big-endian", () => {
        expect(os2ip(new Uint8Array([0x01, 0x02]))).toBe(258n);
        expect(os2ip(new Uint8Array([0x00, 0x00, 0x01, 0x02]))).toBe(258n);
        expect(os2ip(new Uint8Array([]))).toBe(0n);
    });
});

test("os2ip(i2osp(x)) === x", () => {
    // 2^255 - 19: a 32-byte value, like a serialized scalar
    const x = 2n ** 255n - 19n;
    expect(os2ip(i2osp(x, 32))).toBe(x);
});
