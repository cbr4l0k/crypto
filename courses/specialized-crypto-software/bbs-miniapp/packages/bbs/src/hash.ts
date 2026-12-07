import { sha256 } from "@noble/hashes/sha2.js";
import { concatBytes } from "@noble/hashes/utils.js";
import {
  DST_SUFFIX,
  EXPAND_LEN,
  FR_ORDER,
  MAX_DST_LENGTH,
} from "./constants";
import { os2ip } from "./encoding";
import { ExpandMsgXmd } from "./expand_msg";
import type { MessageInput } from "./types";

export function hashToScalar(
  msgOctets: MessageInput,
  dst: Uint8Array,
): bigint {
  if (dst.length > MAX_DST_LENGTH) {
    throw new RangeError(`dst length must be <= ${MAX_DST_LENGTH}`);
  }

  const uniformBytes = new ExpandMsgXmd(
    sha256,
    msgOctets,
    dst,
    EXPAND_LEN,
  ).readAll();

  return os2ip(uniformBytes) % FR_ORDER;
}

export function messagesToScalars(
  messages: MessageInput[],
  apiId: Uint8Array = new Uint8Array(),
): bigint[] {
  const mapDst = concatBytes(apiId, DST_SUFFIX.MAP_MSG_TO_SCALAR);
  const scalars: bigint[] = messages.map((message) =>
    hashToScalar(message, mapDst),
  );
  return scalars;
}
