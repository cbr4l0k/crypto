from primefac import primefac

p = 28151

phi = p - 1

divisors = [2,5,563]

orders = [phi//d for d in divisors]

for g in range(1,p):
    if 1 not in [pow(g,o,p) for o in orders]:
        print(f"{g=}")
        break
