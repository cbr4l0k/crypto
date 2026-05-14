import numpy as np
from math import floor, sqrt

def size(v):
    return sqrt(v.dot(v))

v = np.array([846835985,9834798552])
u = np.array([87502093,123094980])

def gaussian_lattice_reduction(v,u):
    v1 = v
    v2 = u

    while True:
        if size(v2) < size(v1):
            v1, v2 = v2, v1

        m  = round(v1.dot(v2) / v1.dot(v1))
        if m == 0:
            return v1, v2
        v2 = v2 -  ( m * v1 )

v1,v2 = gaussian_lattice_reduction(v,u)

print(v1.dot(v2))
