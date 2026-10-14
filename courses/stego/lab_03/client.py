import socket
import os
from random import randint, sample
from time import sleep

from tools import (
    encode,
    BASE_PORT_CLIENT,
    BASE_PORT_SERVER
)

class Client:
    def __init__(
        self,
        message: str,
        host: str = "127.0.0.1",
        port_client: int = BASE_PORT_CLIENT,
        port_server: int = BASE_PORT_SERVER,
        timeout: float = 1.0,
    ) -> None:

        self.address = (socket.gethostbyname(host), port_server)
        self.source_port = port_client
        self.timeout = timeout
        self.payloads = self._prepare_payloads(message)

    @staticmethod
    def _payloader(message: str) -> list[tuple[int, int]]:
        return [
            encode(position, ord(char))
            for position, char in enumerate(message)
        ]

    @staticmethod
    def _shuffler(num_blocks: int, block: int) -> int:
        return block + num_blocks * randint(1, 20)

    @staticmethod
    def _get_bytes(amount:int) -> bytes:
        """This could be a stream of bytes from an actual file or
        information source, yielded according to the payload's needs.
        However, since it is not part of the exercise and would cause issues
        when trying to find files to stream to the server, I will simply
        generate random bytes 🠫 😁"""
        return os.urandom(amount)

    def _prepare_payloads(self, message: str) -> list[tuple[int, int]]:
        payloads = self._payloader(message)

        if not payloads:
            return []

        self.num_blocks, _ = payloads[-1]

        return [
            (self._shuffler(self.num_blocks, block), encoded)
            for block, encoded in payloads
        ]

    def communicate_size(self) -> None:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.bind(("0.0.0.0", self.source_port))
            sock.settimeout(self.timeout)

            while True:
                data = self._get_bytes(self.num_blocks)
                sock.sendto(data, self.address)
                print("[ ] Trying to communicate the size!")

                try:
                    response, address = sock.recvfrom(1024)

                    if address == self.address and response == b"ACK":
                        print("[✔] Ready for the actual message")
                        return

                except socket.timeout:
                    print("[❌] No ACK received. Retrying...")

    def send_payloads(self) -> None:
            for b, e in sample(self.payloads, k=len(self.payloads)):
                with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:

                    sock.bind(("0.0.0.0", self.source_port + b))
                    sock.settimeout(self.timeout)

                    data = self._get_bytes(e)
                    sock.sendto(data, self.address)
                sleep(0.03)

    def send_end(self) -> None:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.bind(("0.0.0.0", self.source_port))
            sock.sendto(b"", self.address)

    def sender(self) -> None:
        self.communicate_size()
        self.send_payloads()
        self.send_end()



if __name__ == "__main__":
    with open("./really_important_message.txt", encoding="utf-8") as file:
        message = file.readline().strip()

    client = Client(message, host=os.environ.get("SERVER_HOST", "127.0.0.1"))
    client.sender()
