#!/bin/bash

echo "ibase=16; $(openssl x509 -in ./assets/CERTainly_not.pem -noout -modulus | awk -F= '{print $NF}')" | bc | xargs | xargs | sd ' ' '' | wl-copy
