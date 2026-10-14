strings $1 | rg '\d{5}' | xxd -p -r | strings | rg '\d{5}' | xxd -p -r | strings | rg '\d{5}' | xxd -p -r | strings | rg '\d{5}' | xxd -p -r | strings | rg '\d{5}' | xxd -p -r | kitten icat
