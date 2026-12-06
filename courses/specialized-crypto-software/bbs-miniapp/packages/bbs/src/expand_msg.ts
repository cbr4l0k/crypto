/*
    * Functions made according to: https://datatracker.ietf.org/doc/html/draft-irtf-cfrg-hash-to-curve-16#name-expand_message
    *
    * Mimicking the rust implementation: https://github.com/zkcrypto/bls12_381/blob/6bb96951/src/hash_to_curve/expand_msg.rs
    */
import type { CHash, CHashXOF, HashXOF } from "@noble/hashes/utils.js";
import { i2osp } from "./encoding";

const MAX_DST_LENGTH = 255;
const OVERSIZE_DST_SALT = new TextEncoder().encode("H2C-OVERSIZE-DST-")

export type MessageInput = Uint8Array | Iterable<Uint8Array>

function feedMessage(
    message: MessageInput,
    update: (chunk: Uint8Array) => void,
): void {
        if (message instanceof Uint8Array) {
            update(message);
            return;
        }
        for (const chunk of message) {
            update(chunk);
        }
    }

    class ExpandMsgDst {
        private readonly bytes: Uint8Array;

        private constructor(bytes: Uint8Array) {
            if (bytes.length > MAX_DST_LENGTH) {
                throw new RangeError("DST length must be <= 255");
            }
            this.bytes = bytes;
        }

        static forXmd(hash: CHash, dst: Uint8Array): ExpandMsgDst {
            if (hash.outputLen > MAX_DST_LENGTH) {
                throw new RangeError(`Hash output length must be <= ${MAX_DST_LENGTH} bytes`)
            }
            if (dst.length > MAX_DST_LENGTH) {
                const reduced = hash
                .create()
                .update(OVERSIZE_DST_SALT)
                .update(dst)
                .digest();
                return new ExpandMsgDst(reduced)
            }
            return new ExpandMsgDst(dst.slice());
        }

        static forXof(
            hash: CHashXOF,
            dst: Uint8Array,
            oversizeLen = 32,
        ) : ExpandMsgDst {
                if (
                    !Number.isInteger(oversizeLen) ||
                    oversizeLen <= 0 ||
                oversizeLen > MAX_DST_LENGTH
                ) {
                    throw new RangeError("oversizeLen MUST be an integer in 1..=255");
                }
                if (dst.length > MAX_DST_LENGTH) {
                    const hasher = hash
                    .create()
                    .update(OVERSIZE_DST_SALT)
                    .update(dst);
                    const reduced = hasher.xof(oversizeLen);
                    hasher.destroy();
                    return new ExpandMsgDst(reduced);
                }
                return new ExpandMsgDst(dst.slice());
            }

            get data(): Uint8Array {
                return this.bytes;
            }

            get length(): number {
                return this.bytes.length;
            }
    }

    export interface ExpandMessage {
        readInto(output: Uint8Array): number;
        remain(): number;
        readAll(): Uint8Array;
    }

    abstract class BaseExpandMessage implements ExpandMessage {
        abstract readInto(output: Uint8Array): number;
        abstract remain(): number;

        readAll(): Uint8Array {
            const result = new Uint8Array(this.remain());
            this.readInto(result);
            return result;
        }
    }

    function xorBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
        if (a.length !== b.length) {
            throw new RangeError("Buffers must have equal lenght");
        }
        const out = new Uint8Array(a.length);
        for (let j = 0; j < a.length; j++) {
            out[j] = a[j]! ^ b[j]!;
        }
        return out;
    }

    export class ExpandMsgXmd extends BaseExpandMessage {
        private readonly hash: CHash;
        private readonly dst: ExpandMsgDst;
        private readonly b0: Uint8Array;
        private bi: Uint8Array;
        private i: number;
        private bOffs: number;
        private remaining: number;

        constructor(
            hash: CHash,
            message: MessageInput,
            dst: Uint8Array,
            lenInBytes: number,
        ) {
            super();

            if (
                !Number.isInteger(lenInBytes) ||
                lenInBytes < 0 ||
            lenInBytes > 0xffff
            ) {
                throw new RangeError("lenInBytes must be an integer in 0..=65535");
            }

            const ell = Math.ceil(lenInBytes / hash.outputLen);
            if (ell > 255) {
                throw new RangeError("Invalid ExpandMsg usage: ell > 255");
            }

            const normalizedDst = ExpandMsgDst.forXmd(hash, dst);
            const dstLenByte = new Uint8Array([normalizedDst.length]);
            const zPad = new Uint8Array(hash.blockLen);
            const libStr = i2osp(BigInt(lenInBytes), 2);

            const hashB0 = hash.create().update(zPad);
            feedMessage(message, (chunk) => hashB0.update(chunk));
            const b0 = hashB0
                .update(libStr)
                .update(new Uint8Array([0]))
                .update(normalizedDst.data)
                .update(dstLenByte)
                .digest();

            const b1 = hash
                .create()
                .update(b0)
                .update(new Uint8Array([1]))
                .update(normalizedDst.data)
                .update(dstLenByte)
                .digest();

            this.hash = hash;
            this.dst = normalizedDst;
            this.b0 = b0;
            this.bi = b1;
            this.i = 2;
            this.bOffs = 0;
            this.remaining = lenInBytes;
        }

        override readInto(output: Uint8Array): number {
            const readLen = Math.min(this.remaining, output.length);
            const hashSize = this.hash.outputLen;
            let offs = 0;

            while (offs < readLen) {
                const available = hashSize - this.bOffs;
                if (available > 0) {
                    const copyLen = Math.min(available, readLen - offs);
                    output.set(
                        this.bi.subarray(this.bOffs, this.bOffs + copyLen),
                        offs,
                    );
                    offs += copyLen;
                    this.bOffs += copyLen;
                } else {
                    const xored = xorBytes(this.b0, this.bi);
                    this.bi = this.hash
                    .create()
                    .update(xored)
                    .update(new Uint8Array([this.i]))
                    .update(this.dst.data)
                    .update(new Uint8Array([this.dst.length]))
                    .digest();
                    this.bOffs = 0;
                    this.i += 1;
                }
            }

            this.remaining -= readLen;
            return readLen;
        }
        override remain(): number {
            return this.remaining;
        }
}

export class ExpandMsgXof extends BaseExpandMessage {
    private readonly reader: HashXOF<any>;
    private remaining: number;

    constructor(
        hash: CHashXOF,
        message: MessageInput,
        dst: Uint8Array,
        lenInBytes: number,
        oversizeDstLen = 32,
    ) {
            super();
            if (
                !Number.isInteger(lenInBytes) ||
                lenInBytes < 0 ||
            lenInBytes > 0xffff
            ) {
                throw new RangeError("lenInBytes must be an integer in 0..=65535");
            }

            const normalizedDst = ExpandMsgDst.forXof(hash, dst, oversizeDstLen);
            const libStr = i2osp(BigInt(lenInBytes), 2);
            const dstLenByte = new Uint8Array([normalizedDst.length]);

            const reader =  hash.create();
            feedMessage(message, (chunk) => reader.update(chunk));
            reader.update(libStr)
            .update(normalizedDst.data)
            .update(dstLenByte);

            if (lenInBytes === 0) {
                reader.destroy()
            }

            this.reader = reader;
            this.remaining = lenInBytes;
        }

        override readInto(output: Uint8Array): number {
            const len = Math.min(this.remaining, output.length);
            if (len === 0) {
                return 0;
            }

            this.reader.xofInto(output.subarray(0,len));
            this.remaining -= len;

            if (this.remaining === 0) {
                this.reader.destroy();
            }
            return len;
        }

        override remain(): number {
            return this.remaining;
        }
}
