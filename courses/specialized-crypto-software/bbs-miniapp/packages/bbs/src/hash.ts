import { sha256 } from "@noble/hashes/sha2.js";
import { ExpandMsgXmd, type MessageInput } from "./expand_msg";
import { bls12_381 } from "@noble/curves/bls12-381.js";
import { os2ip } from "./encoding";
import { concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";

const EXPAND_LEN = 48;
const r = bls12_381.fields.Fr.ORDER;
const MAP_MSG_TO_SCALAR_DST = utf8ToBytes("MAP_MSG_TO_SCALAR_AS_HASH_")


export function hashToScalar(
    msgOctets: MessageInput,
    dst: Uint8Array
): bigint {

    if (dst.length > 255) {
        throw new RangeError("dst length must be <= 255");
    }

    const uniformBytes = new ExpandMsgXmd( sha256, msgOctets, dst, EXPAND_LEN).readAll()

    return os2ip(uniformBytes) % r;
}

export function messagesToScalars(
    messages: MessageInput[],
    apiId:Uint8Array = new Uint8Array()
): bigint[] {
    const mapDst = concatBytes(apiId, MAP_MSG_TO_SCALAR_DST);
    const scalars: bigint[] = messages.map((message) => hashToScalar(message, mapDst));
    return scalars;
}
