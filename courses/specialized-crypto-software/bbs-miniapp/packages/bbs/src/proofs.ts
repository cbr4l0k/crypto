import { concatBytes, randomBytes } from "@noble/hashes/utils.js";
import { i2osp, octetsToProof, octetsToSignature, os2ip, proofToOctets, serialize } from "./encoding";
import { API_ID, DST_SUFFIX, EXPAND_LEN, FR_ORDER, OCTET_SCALAR_LENGTH, PROOF_LEN_FLOOR, U64_MAX } from "./constants";
import { ExpandMsgXmd } from "./expand_msg";
import { sha256 } from "@noble/hashes/sha2.js";
import type { G1Point, Proof, ProofInitRes, RandomScalarsFn, Serializable } from "./types";
import { createGenerators, P1 } from "./generators";
import { calculateDomain, multiExponentiationG1 } from "./signatures";
import { bls12_381 } from "@noble/curves/bls12-381.js";
import { hashToScalar, messagesToScalars } from "./hash";
import { octetsToPubkey } from "./keys";
const { Fr, Fp12 } = bls12_381.fields;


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

export function proofInit (
    pk: Uint8Array,
    signature: {A: G1Point, e: bigint},
    generators: G1Point[],
    header: Uint8Array = new Uint8Array(),
    messages: bigint[] = [],
    disclosedIndexes: number[] = [],
    apiId: Uint8Array = new Uint8Array(),
    rng: RandomScalarsFn = calculateRandomScalars, // **Note 1
): ProofInitRes {
    // Note 1: I added this as a way to modify the random, this is because in [test vectors for the ProofGen operation](https://datatracker.ietf.org/doc/html/draft-irtf-cfrg-bbs-signatures#name-proof-fixtures) they are using a mocked function

    // Deserialization
    const {A,e} = signature;
    const L = messages.length;
    const R = disclosedIndexes.length;
    const U = L - R;

    if (generators.length !== L + 1) {
        throw new RangeError(`There should be ${L+1} generators`);
    }

    const areIndexesValid = disclosedIndexes.every(
        (idx, i, arr) =>
            Number.isInteger(idx) &&
            idx >= 0 &&
            idx <  L &&
            (i === 0 || idx > arr[i-1]!)
    );

    if (!areIndexesValid) {
        throw new RangeError("Sorry, but your indexes are not valid")
    }

    const undisclosedIndexes = new Array<number>(U);

    let a = 0;
    let b = 0;

    for (let i = 0; i < L; i++) {
        if (i === disclosedIndexes[a]) {
            a++;
        } else {
            undisclosedIndexes[b++] = i;
        }
    }
    const disclosedMessages = disclosedIndexes.map((i) => messages[i]!);
    const undisclosedMessages = undisclosedIndexes.map((j) => messages[j]!);
    const undisclosedGenerators = undisclosedIndexes.map((j) => generators[j+1]!);

    // Procedure
    const randomScalars = rng(5 + U) as [bigint, bigint, bigint, bigint, bigint, ...bigint[]];
    const [r1, r2, eTilde, r1Tilde, r3Tilde, ...mTilde] = randomScalars;

    const domain = calculateDomain(pk, generators, header, apiId)
    const B      = multiExponentiationG1([P1, ...generators], [1n, domain, ...messages])
    const D      = B.multiply(r2)
    const Abar   = A.multiply(Fr.mul(r1, r2))
    const Bbar   = multiExponentiationG1([D, Abar], [r1, Fr.neg(e)])
    const T1     = multiExponentiationG1([Abar, D], [eTilde, r1Tilde])
    const T2     = multiExponentiationG1([D, ...undisclosedGenerators], [r3Tilde, ...mTilde])

    return { Abar, Bbar, D, T1, T2, domain, L, disclosedIndexes, disclosedMessages, e, undisclosedMessages, randomScalars };
}

export function proofChallengeCalculate (
    initRes: ProofInitRes,
    ph: Uint8Array = new Uint8Array(),
    apiId: Uint8Array = new Uint8Array(),
): bigint {
    // Deserialization
    const {Abar, Bbar, D, T1, T2, domain, disclosedIndexes, disclosedMessages} = initRes;
    const R = disclosedMessages.length;

    if (ph.length > U64_MAX) {
        throw new RangeError("presentation header (ph) is way too big");
    }
    if (R > U64_MAX) {
        throw new RangeError("there's way too many disclosedMessages");
    }
    if (disclosedMessages.length !== disclosedIndexes.length) {
        throw new RangeError("Amount of messages and amount of indexes do not match... sorry");
    }

    const cArr: Serializable[] = [R];
    for (let i = 0; i < R; i++) {
        cArr.push(disclosedIndexes[i]!, disclosedMessages[i]!);
    }
    cArr.push(Abar, Bbar, D, T1, T2, domain);
    const cOcts = concatBytes(serialize(cArr), i2osp(BigInt(ph.length), 8), ph)

    return hashToScalar(cOcts, concatBytes(apiId, DST_SUFFIX.HASH_TO_SCALAR));
}

export function proofFinalize(
    initRes: ProofInitRes,
    challenge: bigint,
): Uint8Array {
    const {
        Abar,
        Bbar,
        D,
        L,
        disclosedIndexes,
        disclosedMessages,
        e,
        undisclosedMessages,
        randomScalars,
    } = initRes;

    if (disclosedMessages.length !== disclosedIndexes.length) {
        throw new RangeError("disclosedMessages and disclosedIndexes length mismatch");
    }

    if (disclosedIndexes.some((i) => i < 0 || i >= L)) {
        throw new RangeError("disclosedIndexes out of range");
    }

    if (
        e === undefined ||
        undisclosedMessages === undefined ||
        randomScalars === undefined
    ) {
        throw new Error("proofFinalize requires e, undisclosedMessages, and randomScalars");
    }

    if (e <= 0n || e >= FR_ORDER) {
        throw new RangeError("Invalid e: must be in 1..r-1");
    }

    if (randomScalars.length !== undisclosedMessages.length + 5) {
        throw new RangeError("randomScalars length must equal undisclosedMessages.length + 5");
    }

    const [r1, r2, eTilde, r1Tilde, r3Tilde, ...mTilde] = randomScalars as [bigint, bigint, bigint, bigint, bigint, ...bigint[]];

    const r3 = Fr.inv(r2);
    const eHat = Fr.add(eTilde, Fr.mul(e, challenge));
    const r1Hat = Fr.sub(r1Tilde, Fr.mul(r1, challenge));
    const r3Hat = Fr.sub(r3Tilde, Fr.mul(r3, challenge));

    const mHat = mTilde.map((m, j) =>
        Fr.add(m, Fr.mul(undisclosedMessages[j]!, challenge))
    );

    return proofToOctets({
        Abar,
        Bbar,
        D,
        eHat,
        r1Hat,
        r3Hat,
        commitments: mHat,
        c: challenge,
    });
}

export function proofVerifyInit(
    pk: Uint8Array,
    proof: Proof,
    generators: G1Point[],
    header: Uint8Array = new Uint8Array(),
    disclosedMessages: bigint[] = [],
    disclosedIndexes: number[] = [],
    apiId: Uint8Array = new Uint8Array(),
): ProofInitRes {
    // Deserialization
    const { Abar, Bbar, D, eHat, r1Hat, r3Hat, commitments, c } = proof;
    const U = commitments.length;
    const R = disclosedIndexes.length;
    const L = R + U;

    if (disclosedMessages.length !== R) {
        throw new RangeError("disclosedMessages and disclosedIndexes length mismatch");
    }

    const areIndexesValid = disclosedIndexes.every(
        (idx, i, arr) =>
            Number.isInteger(idx) &&
            idx >= 0 &&
            idx < L &&
            (i === 0 || idx > arr[i - 1]!),
    );

    if (!areIndexesValid) {
        throw new RangeError("Sorry, but your indexes are not valid");
    }

    if (generators.length !== L + 1) {
        throw new RangeError("generators length is not correct");
    }

    const undisclosedIndexes = new Array<number>(U);
    let a = 0;
    let b = 0;
    for (let i = 0; i < L; i++) {
        if (i === disclosedIndexes[a]) {
            a++;
        } else {
            undisclosedIndexes[b++] = i;
        }
    }

    const Q1 = generators[0]!;
    const disclosedGenerators = disclosedIndexes.map((i) => generators[i + 1]!);
    const undisclosedGenerators = undisclosedIndexes.map((j) => generators[j + 1]!);

    // Procedure
    const domain = calculateDomain(pk, generators, header, apiId);
    const T1 = multiExponentiationG1([Bbar, Abar, D], [c, eHat, r1Hat]);
    const Bv = multiExponentiationG1(
        [P1, Q1, ...disclosedGenerators],
        [1n, domain, ...disclosedMessages],
    );
    const T2 = multiExponentiationG1(
        [Bv, D, ...undisclosedGenerators],
        [c, r3Hat, ...commitments],
    );

    return {
        Abar,
        Bbar,
        D,
        T1,
        T2,
        domain,
        L,
        disclosedIndexes,
        disclosedMessages,
    };
}

export function coreProofGen(
    pk: Uint8Array,
    signature: Uint8Array,
    generators: G1Point[],
    header: Uint8Array = new Uint8Array(),
    ph: Uint8Array = new Uint8Array(),
    messages: bigint[] = [],
    disclosedIndexes: number[] = [],
    apiId: Uint8Array = new Uint8Array(),
    rng: RandomScalarsFn = calculateRandomScalars,
): Uint8Array {
    const signatureResult = octetsToSignature(signature);

    const initRes = proofInit(pk, signatureResult, generators, header, messages, disclosedIndexes, apiId, rng);

    const challenge = proofChallengeCalculate(initRes, ph, apiId);

    return proofFinalize(initRes, challenge);
}

export function coreProofVerify(
    pk: Uint8Array,
    proof: Uint8Array,
    generators: G1Point[],
    header: Uint8Array = new Uint8Array(),
    ph: Uint8Array = new Uint8Array(),
    disclosedMessages: bigint[] = [],
    disclosedIndexes: number[] = [],
    apiId: Uint8Array = new Uint8Array(),
): boolean {
    try {
        // Deserialization
        const proofResult = octetsToProof(proof);
        const { Abar, Bbar, c: cp } = proofResult;

        const W = octetsToPubkey(pk);

        // Procedure
        const initRes = proofVerifyInit(pk, proofResult, generators, header, disclosedMessages, disclosedIndexes, apiId);

        const challenge = proofChallengeCalculate(initRes, ph, apiId);

        if (cp !== challenge) {
            throw new Error("invalid challenge");
        }

        const lhs = Fp12.mul(
            bls12_381.pairing(Abar, W),
            bls12_381.pairing(Bbar, bls12_381.G2.Point.BASE.negate()),
        );

        if (!Fp12.eql(lhs, Fp12.ONE)) {
            throw new Error("sorry, invalid proof");
        }
    } catch {
        return false;
    }
    return true;
}

export function proofGen(
    pk: Uint8Array,
    signature: Uint8Array,
    header: Uint8Array = new Uint8Array(),
    ph: Uint8Array = new Uint8Array(),
    messages: Uint8Array[] = [],
    disclosedIndexes: number[] = [],
    rng: RandomScalarsFn = calculateRandomScalars,
): Uint8Array {
    const messageScalars = messagesToScalars(messages, API_ID);
    const generators = createGenerators(messages.length + 1, API_ID);
    return coreProofGen(pk, signature, generators, header, ph, messageScalars, disclosedIndexes, API_ID, rng);
}

export function proofVerify(
    pk: Uint8Array,
    proof: Uint8Array,
    header: Uint8Array = new Uint8Array(),
    ph: Uint8Array = new Uint8Array(),
    disclosedMessages: Uint8Array[] = [],
    disclosedIndexes: number[] = [],
): boolean {
    try {
        // Deserialization
        if (proof.length < PROOF_LEN_FLOOR) {
            throw new RangeError("proof is way too small");
        }
        const U = Math.floor((proof.length - PROOF_LEN_FLOOR) / OCTET_SCALAR_LENGTH);
        const R = disclosedIndexes.length;

        // Procedure
        const messageScalars = messagesToScalars(disclosedMessages, API_ID);
        const generators = createGenerators(U + R + 1, API_ID);
        return coreProofVerify(pk, proof, generators, header, ph, messageScalars, disclosedIndexes, API_ID);
    } catch {
        return false;
    }
}
