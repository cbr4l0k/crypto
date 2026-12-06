export function i2osp(x: bigint, xLen: number): Uint8Array {
    /*
     * According to the [rfc8017](https://datatracker.ietf.org/doc/html/rfc8017#section-4.1) specification:
     *
     * I2OSP converts a nonnegative integer to an octet string of a
     * specifified length.
     *
     * Input:
     *  x        Nonnegative integer to be converted
     *  xLen     Intended lengh
     * Output:
     *  X       Corresponding octet string of lenght xLen
     * Error:   "integer too large"
    */
    if (x >= 256n ** BigInt(xLen) || x < 0n) {
        throw new RangeError("integer too large");
    }

    let X: Uint8Array = new Uint8Array(xLen);

    for (let i = xLen - 1; i >= 0; i--) {
        X[i] = Number(x & 0xffn);
        x >>= 8n;
    }
    return X;
};

export function os2ip (X: Uint8Array): bigint {
    /*
     * According to the [rfc8017](https://datatracker.ietf.org/doc/html/rfc8017#section-4.1) specification:
     *
     * OS2IP converts an octet string to a nonnegative integer
     *
     * Input:
     *  X       Octet string to be converted
     * Output:
     *  x       Corresponding nonnegative integer
    */
    let x: bigint = 0n;
    for (const b of X) {
        x = (x << 8n) + BigInt(b);
    }
    return x;

}
