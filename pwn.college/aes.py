from Crypto.Cipher import AES


KEY = bytes.fromhex("c10b1117f072f8aabe283856e8ae22d7")
FLAG = bytes.fromhex("f11f0e1410d979118a0fac83b1433ab619ae315b34935ff8acbeb411c6466844afeea85bc66313515c6d74b2220a5044fce5206ea36c9421278ed6de13d72549")


cipher = AES.new(KEY, AES.MODE_ECB)

print(cipher.decrypt(FLAG).decode())
