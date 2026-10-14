# For this to work, first you should create an account in `https://cryptopro.ru`
# and then download the `linux-amd64_deb.tgz` file from
# `https://cryptopro.ru/products/csp/downloads`, extract it in the current folder,
# and then this can work fine 😄

FROM ubuntu:22.04
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
	ca-certificates lsb-release libccid libpcsclite1 pcscd opensc \
      	file less nano procps \
	&& rm -rf /var/lib/apt/lists/*

COPY linux-amd64_deb /tmp/cprocsp
RUN cd /tmp/cprocsp \
	 && dpkg -i cprocsp-compat-debian_*.deb \
	 && dpkg -i lsb-cprocsp-base_*.deb lsb-cprocsp-rdr-64_*.deb \
 		lsb-cprocsp-capilite-64_*.deb lsb-cprocsp-kc1-64_*.deb \
    		lsb-cprocsp-ca-certs_*.deb \
	 && (dpkg -i cprocsp-curl-64_*.deb cprocsp-pki-cades-64_*.deb || true) \
	 && rm -rf /tmp/cprocsp

ENV PATH="/opt/cprocsp/bin/amd64:/opt/cprocsp/sbin/amd64:${PATH}"
CMD ["sleep", "infinity"]
