import numpy as np
from numpy import linalg

basis = [
        [6,2,-3],
        [5,1,4],
        [2,7,1]
        ]


print("det =", round(abs(linalg.det(np.matrix(basis))), 12))
