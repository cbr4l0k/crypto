e, N = (73, 4890265281602557)
c = 115388003570327

x = c
prev = None

for i in range(1, N):
    prev = x
    x = power_mod(x, e, N)
    if x == c:
        print(f"found cycle at t = {i}")
        print(f"m = {prev}")
        break
