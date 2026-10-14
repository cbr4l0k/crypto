primes = (588,665,216,113,642,4,836,114,851,492,819,237)

p01,p02,p03,p04,p05,p06,p07,p08,p09,p10,p11,p12 = primes




a = pow(p02,2) - (p03*p01)
b = pow(p04,2) - (p05*p03)
print(f"{a=}")
print(f"{b=}")

p = gcd(a,b)
print(f"{p=}")

p01_inv = power_mod(p01,-1,p)
print(f"{p01_inv=}")

x = mod(p02 * p01_inv, p)
print(f"{x=}")

print("crypto{" + f"{p},{x}" + "}")






#
