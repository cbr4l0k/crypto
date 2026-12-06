import { expect, test } from "bun:test";

test("Testing exponentials", () => {
    const lhs: bigint = -(2n ** 63n) - 2n ** 62n - 2n ** 60n - 2n ** 57n - 2n ** 48n - 2n ** 16n;
    const rhs: bigint = -((1n << 63n) + (1n << 62n) + (1n << 60n) + (1n << 57n) + (1n << 48n) + (1n << 16n));
     expect(lhs === rhs).toBe(true);
})
