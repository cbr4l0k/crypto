FILE=./give_me_that_digest.txt

md5=$(md5sum "$FILE" | awk '{print $1}')
sha1=$(sha1sum "$FILE" | awk '{print $1}')
sha256=$(sha256sum "$FILE" | awk '{print $1}')
sha3512=$(openssl dgst -sha3-512 "$FILE" | awk '{print $NF}')
streebog=$(rhash --gost12-256 "$FILE" | awk '{print $1}')

echo "MD5:          ${md5} $(( ${#md5} * 4 )) $(( ${#md5} / 2 ))"
echo "SHA1:         ${sha1} $(( ${#sha1} * 4 )) $(( ${#sha1} / 2 ))"
echo "SHA-256:      ${sha256} $(( ${#sha256} * 4 )) $(( ${#sha256} / 2 ))"
echo "SHA3-512:     ${sha3512} $(( ${#sha3512} * 4 )) $(( ${#sha3512} / 2 ))"
echo "Streebog-256: ${streebog} $(( ${#streebog} * 4 )) $(( ${#streebog} / 2 ))"
