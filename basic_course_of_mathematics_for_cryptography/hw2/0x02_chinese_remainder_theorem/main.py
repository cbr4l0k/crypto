a, b = 13, 11
x, y, u, v = 0, 1, 1, 0

while a != 0:
    print(f"{a=},{b=}")
    q, r = divmod(b, a)
    print(f"{q=},{r=}")
    b, a = a, r
    x, u = u - q * x, x
    y, v = v - q * y, y
    print(f"{x=},{u=}")
    print(f"{y=},{v=}")
    print("======")
