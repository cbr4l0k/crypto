def mult_gf25(v):
    """
    In python, the left shift `<<` operator works like the multiplication operator in our field.

    1 << 1
    00001 -> 0001
    1 << 2
    00001 -> 00010 -> 00100
    ︰
    ︰
    1 << 5
    00001 -> 00010 -> 00100 -> 01000 -> 10000 -> 00101

    And the xor operator `^` would be the addition.

      01101  (ɑ³+ɑ²+1)
    ^ 01011  (ɑ³+ɑ +1)
    -------
      00110  (ɑ²+ɑ)
    """
    v <<= 1  # This is like multiplying by ɑ
    #        vvvvv
    # (and)  11111
    # ------------
    # if a >= 11111 -> 32, else 0
    if v & (1 << 5):  # Checks if the previous mult. overflowed
        v ^= 1 << 5  # moves the additional bit into the beginning (reminder)
        v ^= (1 << 2) | (1 << 0)  # Adds ɑ²+1 (the primitive)
    return v & ((1 << 5) - 1)  # Constrains the elements to the lower 5 bits


def int_to_tuple(v: int, bits: int = 5) -> tuple[int, ...]:
    """Uses Python's `b` presentation type with zero-padding to width `bits`; negative inputs are not supported."""
    assert v > 0, "`v` should always be positive"
    return tuple(int(c) for c in f"{v:0{bits}b}")


def tuple_to_typst(t: tuple[int, ...], var: str = "ɑ") -> str|None:
    """THIS WAS MADE USING CHAT GPT"""
    n = len(t)
    terms: list[str] = []

    for i, bit in enumerate(t):
        if bit not in (0, 1):
            raise ValueError(f"Expected bits 0/1, got {bit} at index {i}.")
        if bit == 0:
            continue

        exp = n - 1 - i
        if exp == 0:
            terms.append("1")
        elif exp == 1:
            terms.append(var)
        else:
            # Typst: if superscript is “multiple things” (e.g., 10), wrap in parentheses.
            sup = str(exp)
            terms.append(f"{var}^{sup}" if len(sup) == 1 else f"{var}^({sup})")

    return "+".join(terms) if terms else None


def main():
    final_string = "[$0$], [$0$], [$(0,0,0,0,0)$],\n"
    v = 1
    for i in range(0, 31):
        t = int_to_tuple(v)
        s = tuple_to_typst(t)
        if i == 0:
            final_string += f"[$1$]"
        elif i == 1:
            final_string += f"[$ɑ$]"
        else:
            final_string += f"[$ɑ^{i}$]"
        final_string += f", [${s}$], [${str(t)}$],\n"
        v = mult_gf25(v)

    print(final_string)


if __name__ == "__main__":
    main()
