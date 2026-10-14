state = 0b1001

num = ""

for i in range(16):
    num += f"{state&1}"
    nbit =  ( state ^ (state >> 1) ) & 1
    state = (state >> 1) | (nbit << 3)

num = int(num, 2)

print(f"{num:04b} = {num}")
