import os
import socket

from tools import (
    decode,
    BASE_PORT_CLIENT,
    BASE_PORT_SERVER,
    MAX_PAYLOAD_SIZE,
)


class Server:
    def __init__(
        self,
        host: str = "127.0.0.1",
        port: int = BASE_PORT_SERVER,
        client_port: int = BASE_PORT_CLIENT,
    ) -> None:
        self.address = (host, port)
        self.client_port = client_port

        self.num_blocks = 0
        self.characters: dict[int, str] = {}
        self.client_ip: str | None = None

    def _reset(self) -> None:
        self.num_blocks = 0
        self.characters = {}
        self.client_ip = None

    def _get_block(self, source_port: int) -> int:
        offset = source_port - self.client_port

        return ((offset - 1) % self.num_blocks) + 1

    def _receive_size(
        self,
        sock: socket.socket,
        data: bytes,
        address: tuple[str, int],
    ) -> None:
        if self.num_blocks == 0:
            self.num_blocks = len(data)
            self.client_ip = address[0]

            print(f"[✔] Number of blocks: {self.num_blocks}")

        sock.sendto(b"ACK", address)
        print("[✔] Size acknowledged")

    def _receive_payload(
        self,
        data: bytes,
        address: tuple[str, int],
    ) -> None:
        block = self._get_block(address[1])
        encoded = len(data)

        try:
            position, value = decode(block, encoded)
        except AssertionError:
            print("[❌] Invalid payload")
            return

        self.characters[position] = chr(value)

        print(
            f"[✔] Received position {position}: "
            f"{chr(value)!r}"
        )

    def receive(self, expected_length: int | None = None) -> str:
        with socket.socket(
            socket.AF_INET,
            socket.SOCK_DGRAM,
        ) as sock:

            sock.bind(self.address)
            print("[ ] Server listening...")

            while True:
                data, address = sock.recvfrom(MAX_PAYLOAD_SIZE + 1)

                # Empty datagram from the base port marks end of transmission
                if (
                    address[1] == self.client_port
                    and not data
                    and self.num_blocks
                    and address[0] == self.client_ip
                ):
                    print("[✔] End of transmission")
                    print(f"\n[✔] Reconstructed message: {self.get_message()}\n")
                    self._reset()
                    print("[ ] Server listening...")
                    continue

                # Initial handshake
                if address[1] == self.client_port:
                    if (
                        self.client_ip is None
                        or address[0] == self.client_ip
                    ):
                        self._receive_size(sock, data, address)
                    continue

                # Ignore packets before initialization
                if self.num_blocks == 0:
                    continue

                # Ignore other clients
                if address[0] != self.client_ip:
                    continue

                # Process encoded character
                self._receive_payload(data, address)

                # Stop once all characters have arrived
                if (
                    expected_length is not None
                    and len(self.characters) == expected_length
                ):
                    return self.get_message()

    def get_message(self) -> str:
        return "".join(
            self.characters[position]
            for position in sorted(self.characters)
        )


if __name__ == "__main__":
    server = Server(host=os.environ.get("HOST", "127.0.0.1"))

    try:
        server.receive()
    except KeyboardInterrupt:
        pass

    if server.characters:
        print(f"\n[✔] Partial message: {server.get_message()}")
