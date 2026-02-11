from itertools import combinations

# What is the pair that give common bad answers

p = 13
key_pairs = [ ( 1,10 ), ( 2,12 ), (  3,8 ), (  4,4 ), ]

def mod_inv(a:int, p:int) -> int:
    for i in range(1, p):
        if (a * i) % p == 1:
            return i
    raise ValueError(f"No modular inverse for {a} mod {p}")

def get_secret(kp1:tuple[int,int], kp2:tuple[int,int], p:int) -> int:
    """I'm really sorry about the amount of modulo operations here...
    But python handles operations in a weird order, and at least doing it this 
    way let's me sleep at night knowing the result is correct 😸
    """
    x1,y1 = kp1
    x2,y2 = kp2
    s_num = ( ( x1*y2 % p ) - ( x2*y1 % p ) ) % p
    s_den = ( x1 - x2 ) % p

    return ( s_num * mod_inv(s_den, p) ) % p

def main():
    kp_combs = combinations(key_pairs,2)

    for kp1,kp2 in kp_combs:
        s = get_secret(kp1=kp1, kp2=kp2, p=p)
        print(f"{str(kp1):>7}{str(kp2):<7} = {int(s)}")
        print()

main()
for _ in range(20):
    print()
