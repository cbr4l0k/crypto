from Crypto.Util.Padding import pad, unpad
from collections import defaultdict
import pandas as pd
import json


MODELS = ["pkcs7", "iso7816", "x923"]
pads = defaultdict(dict)


for i in range(17):
    word = b"a" * i
    for m in MODELS:
        pads[m][i] = pad(word, block_size=16, style=m)


df = pd.DataFrame.from_dict(pads)

print(df)
