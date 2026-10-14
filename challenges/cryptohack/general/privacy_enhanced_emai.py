from Crypto.PublicKey import RSA


# rsa = RSA.importKey('./assets/privacy_enhanced_mail.pem')

key = ""
with open("./assets/privacy_enhanced_mail.pem", 'r') as f:
    key = "".join(f.readlines())

print(RSA.importKey(key).d)
