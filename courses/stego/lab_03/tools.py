from dotenv import load_dotenv
import os

load_dotenv()
LOWER_LIMIT = int(os.environ["LOWER_LIMIT"]) # 32
UPPER_LIMIT = int(os.environ["UPPER_LIMIT"]) # 126
BASE_PORT_CLIENT = int(os.environ["BASE_PORT_CLIENT"]) # 40000
BASE_PORT_SERVER = int(os.environ["BASE_PORT_SERVER"]) # 40000
MAX_PAYLOAD_SIZE = int(os.environ["MAX_PAYLOAD_SIZE"]) # 1500
BASE = UPPER_LIMIT - LOWER_LIMIT + 1
BLOCK_SIZE = (MAX_PAYLOAD_SIZE + 1) // BASE

def encode(position: int, value:int) -> tuple[int, int]:
    assert LOWER_LIMIT <= value <= UPPER_LIMIT, f'{value=}'
    assert 0 <= position < BLOCK_SIZE * (MAX_PAYLOAD_SIZE + 1), f'{position=}'

    block, local = divmod(position, BLOCK_SIZE)
    block += 1
    encoded = local * BASE + (value - LOWER_LIMIT)

    return block, encoded

def decode(block: int, encoded: int) -> tuple[int, int]:
    assert 1 <= block <= MAX_PAYLOAD_SIZE
    assert 0 <= encoded < BLOCK_SIZE * BASE

    local, offset = divmod(encoded, BASE)
    position = (block-1) * BLOCK_SIZE + local
    value = offset + LOWER_LIMIT

    return position, value
