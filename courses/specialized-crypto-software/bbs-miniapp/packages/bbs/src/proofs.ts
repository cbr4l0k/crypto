import { randomBytes } from "@noble/hashes/utils.js";
import { os2ip } from "./encoding";
import { EXPAND_LEN, FR_ORDER } from "./constants";
import { ExpandMsgXmd } from "./expand_msg";
import { sha256 } from "@noble/hashes/sha2.js";

export function calculateRandomScalars(count: number): bigint[] {
    return Array.from(
        { length: count},
        () => os2ip(randomBytes(EXPAND_LEN)) % FR_ORDER
    )
}

export function seededRandomScalars(
    seed: Uint8Array,
    dst: Uint8Array,
    count: number
): bigint[] {
    if (count * EXPAND_LEN > 0xffff) {
        throw new RangeError("count is way too big")
    }

    const v = new ExpandMsgXmd(sha256, seed, dst, count * EXPAND_LEN).readAll();

    return Array.from(
        { length: count },
        (_, i) => os2ip(v.subarray(
            i * EXPAND_LEN,
            (i + 1) * EXPAND_LEN
        )) % FR_ORDER
    );
}
