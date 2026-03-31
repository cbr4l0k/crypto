import io
from PIL import Image, ImageChops
from Crypto.Util.strxor import strxor


lemur = Image.open('assets/lemur_xor_lemur.png')
flag  = Image.open('assets/lemur_xor_flag.png')

lemur_minus_flag = ImageChops.subtract(lemur, flag)
flag_minus_lemur = ImageChops.subtract(flag, lemur)

lemur_minus_flag.show()
flag_minus_lemur.show()
ImageChops.add(lemur_minus_flag, flag_minus_lemur).show()
print(help(ImageChops))
