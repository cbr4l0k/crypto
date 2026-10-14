from math import sqrt

class Vector:
    def __init__(self,v):
        self.v = v

    def __add__(self, other):
        if not isinstance(other, Vector):
            raise ValueError(f"{other} is not a vector")
        return Vector([a+b for a,b in zip(self.v, other.v)])

    def __mul__(self, other) -> Vector | int | float:
        if isinstance(other, int) or isinstance(other, float):
            return Vector([other*i for i in self.v])

        if isinstance(other, Vector):
            return sum([a*b for a,b in zip(self.v, other.v)])

        raise ValueError(f"Operation not implemented")

    def __rmul__(self, other):
        return self.__mul__(other)

    def __repr__(self):
        return f"V[{','.join([str(i) for i in self.v])}]"

    def projection(self, other):
        if not isinstance(other, Vector):
            raise ValueError(f"{other} is not a vector")
        return other * ( (self * other) / (other * other) )

if __name__ == "__main__":
    V = [
            Vector([4,1,3,-1]),
            Vector([2,1,-3,4]),
            Vector([1,0,-2,7]),
            Vector([6,2,9,-5]),
            ]

    U = [V[0]]
    for i in range(1,len(V)):
        nu = sum([V[i].projection(U[j]) for j in range(i)], Vector([0,0,0,0]))
        u_i = V[i] + ( -1 *nu )
        U.append(u_i)

    print(round(U[3].v[1], 5))
