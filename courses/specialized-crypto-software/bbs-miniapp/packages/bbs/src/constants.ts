import { bls12_381 } from "@noble/curves/bls12-381.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";

/**
 * BLS12-381-SHA-256 ciphersuite parameters
 * (`draft-irtf-cfrg-bbs-signatures`).
     */
export const CIPHERSUITE_ID = utf8ToBytes(
  "BBS_BLS12381G1_XMD:SHA-256_SSWU_RO_",
);
export const API_ID = utf8ToBytes(
  "BBS_BLS12381G1_XMD:SHA-256_SSWU_RO_H2G_HM2S_",
);

export const EXPAND_LEN = 48;
export const OCTET_SCALAR_LENGTH = 32;
export const OCTET_POINT_LENGTH = 48;
export const MAX_DST_LENGTH = 255;
export const U64_MAX = (1n << 64n) - 1n;
export const PROOF_LEN_FLOOR = 3 * OCTET_POINT_LENGTH + 4 * OCTET_SCALAR_LENGTH;

/** Order `r` of the BLS12-381 G1/G2 scalar field Fr. */
export const FR_ORDER = bls12_381.fields.Fr.ORDER;

/** Domain separation tag suffixes defined by the BBS specification. */
export const DST_SUFFIX = {
    BP_MESSAGE_GENERATOR_SEED: utf8ToBytes("BP_MESSAGE_GENERATOR_SEED"),
    HASH_TO_SCALAR: utf8ToBytes("H2S_"),
    KEYGEN_DST: utf8ToBytes("KEYGEN_DST_"),
    MAP_MSG_TO_SCALAR: utf8ToBytes("MAP_MSG_TO_SCALAR_AS_HASH_"),
    MESSAGE_GENERATOR_SEED: utf8ToBytes("MESSAGE_GENERATOR_SEED"),
    SIG_GENERATOR_DST: utf8ToBytes("SIG_GENERATOR_DST_"),
    SIG_GENERATOR_SEED: utf8ToBytes("SIG_GENERATOR_SEED_"),
} as const;
