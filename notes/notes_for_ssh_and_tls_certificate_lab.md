---
title: "Notes for ssh and tls certificate lab"
status: "draft"
priority: "medium"
created: "2026-10-19T19:39"
updated: "2026-10-19T19:39"
tags:
  - "t/tech"
  - "t/security"
  - "t/crypto"
---

# Content

Let's start by creating the **Authority**. For the TLS, I'll be using
`openssl` (which I normally use to generate random strings) to generate the
private key... this is really important, because anyone that has access to
this keyh can issue certificates trusted by the `Kafka` ecosystem.

```bash
openssl genpkey -algorithm RSA \
  -pkeyopt rsa_keygen_bits:4096 \
  -out ca.key
```

Now, let's use it to create a `self-signed CA cert`:

```bash
openssl req -x509 -new \
    -key ca.key \
    -sha256 \
    -days 123 \
    -out ca.crt \
    -subj "/CN=Kafka-Network-TLS-CA"
```


**Important data:** 

- `RSA signatures`: In practice, certificates signatures use a secure
  padding scheme, such as RSA-PSS or PKCS#v1.5. The verifier checks the
  signature against the certificate's signed data using the issuer's public
  key.
- `X.509 certificates`: A certificate binds a subject's identity to its
  public key, along with validity dates, extensions, and other properties.
  The issuer's signature protects that binding.

Now, for `SSH`:

`ssh-keygen -t ed25519 -f ssh_ca -c "Kafka-Network-SSH-CA"`

The logic behind `ssh` cert, is to contain the public key of the recipient
signed by the `ssh ca`. So the machine is not actually asking itself it
trust the incoming user; but, the server that signed that certificate. 

## mTLS

Because I'll be using `mTLS` (mutual TLS), I will have also to give a
certificate signed by the TLS CA to the broker. Starting by it's personal
private key for the broker:

```bash
openssl genpkey -algorithm RSA \
  -pkeyopt rsa_keygen_bits:2048 \
  -out broker/broker.key
```

Then, the next big step is for the broker to get a certificate from the CA,
which verifies it's identity and generates a proof of trust in the system.
But before this, the broker needs to prepare everything; in the end, the CA
only checks and signs.

The first thing to do, is to generate a `.crs` file, which contains the
broker's public key, and signature wich claims the `broker` identity.

```bash
openssl req -new \
  -key broker/broker.key \
  -out broker/broker.csr \
  -subj "/CN=broker"
```

Also, the broker designs a `.ext` file, that defines the properties of the
desired certificate. In a production environment, the CA would verify this
file before actually using it to grant persmissions to the broker's
certificate; but, I won't do it because I'm actually controlling both sides
of the situation, and this is just for a lab 😅. 

Using then  `ca.crt` (gathers the identity of the CA), and the `ca.key`
(proofs the identity of the CA), together with the broker generated files,
the folllowing command is used to generate the actual certificate
`broker.crt`:

```bash
openssl x509 -req \
  -in broker/broker.csr \
  -CA ca/tls/ca.crt \
  -CAkey ca/tls/ca.key \
  -CAcreateserial \
  -out broker/broker.crt \
  -days 365 \
  -sha256 \
  -extfile broker/broker.ext
```

Having the broker ready, now let's tart with the actual kafka setup.


We start byh generating a PKCS#12 keystore, that bounds the private key and
the certificate; because Kafka needs access to both.

```bash
mkdir -p broker/secrets
openssl pkcs12 -export \
  -in broker/broker.crt \
  -inkey broker/broker.key \
  -certfile ca/tls/ca.crt \
  -name broker \
  -out broker/secrets/broker.keystore.p12
```

## Some docker

For docker, I'll use a general `Dockerfile` in root, and use the `FROM
<image> AS <alias>` sintax to actually define each of the services. 

For kafka, the following variables are necesary to tell the image what's a
broker, what's a consumer, or a producer.

This ones are the ones for the `broker`:

```
KAFKA_NODE_ID: 1
KAFKA_PROCESS_ROLES: "broker,controller"
KAFKA_CONTROLLER_QUORUM_VOTERS: "1@broker:9094"

KAFKA_LISTENERS: "SSL://:9093,CONTROLLER://:9094"
KAFKA_ADVERTISED_LISTENERS: "SSL://broker:9093"
KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: "SSL:SSL,CONTROLLER:PLAINTEXT"

KAFKA_INTER_BROKER_LISTENER_NAME: "SSL"
KAFKA_CONTROLLER_LISTENER_NAMES: "CONTROLLER"

KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1
KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: 1
KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: 1
KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS: 0
```

the broker also needs the following variables to let the broker know how to
access to the credentials, certificates, keys, etc...

```
KAFKA_SSL_KEYSTORE_FILENAME: "broker.keystore.p12"
KAFKA_SSL_KEYSTORE_TYPE: "PKCS12"
KAFKA_SSL_KEYSTORE_CREDENTIALS: "keystore_creds"
KAFKA_SSL_KEY_CREDENTIALS: "key_creds"

KAFKA_SSL_TRUSTSTORE_FILENAME: "broker.truststore.p12"
KAFKA_SSL_TRUSTSTORE_TYPE: "PKCS12"
KAFKA_SSL_TRUSTSTORE_CREDENTIALS: "truststore_creds"

KAFKA_SSL_CLIENT_AUTH: "required"
```


