//! Seeded pseudorandom bit-string payload.
//!
//! Bits are packed into `Vec<u8>`: bit `i` is bit `(i % 8)` of `bytes[i / 8]`
//! (LSB of each byte first). `len_bits` is the logical length; the last byte
//! may have unused high bits.
//!
//! Generate with `rand::rngs::StdRng` so the same `seed` always yields the same bits.
use rand::{RngCore, SeedableRng, rngs::StdRng};

/// Binary payload to embed / recovered bits after extraction.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Payload {
    /// Packed bits, 8 per byte. Bit 0 is the LSB of `bytes[0]`.
    pub bytes: Vec<u8>,
    /// Number of valid bits. May be less than `bytes.len() * 8`.
    pub len_bits: usize,
}

impl Payload {
    pub fn new(bytes: Vec<u8>, len_bits: usize) -> Self {
        Self { bytes, len_bits }
    }

    /// Zeroed payload with room for `len_bits` bits.
    pub fn with_len(len_bits: usize) -> Self {
        Self {
            bytes: vec![0; len_bits.div_ceil(8)],
            len_bits,
        }
    }

    /// Build `len_bits` pseudorandom bits from `seed` via `StdRng`.
    pub fn generate(seed: u64, len_bits: usize) -> Self {
        // Not safe because only accepts 64 bits low capacity 😅
        let mut rng = StdRng::seed_from_u64(seed);
        let mut bytes = vec![0u8; len_bits];
        rng.fill_bytes(&mut bytes);

        Self { bytes, len_bits }
    }

    pub fn len(&self) -> usize {
        self.len_bits
    }

    pub fn is_empty(&self) -> bool {
        self.len_bits == 0
    }

    pub fn as_bytes(&self) -> &[u8] {
        &self.bytes
    }

    /// Bit `index` in `0 .. len_bits`. Panics if out of range.
    pub fn get(&self, index: usize) -> bool {
        assert!(
            index < self.len_bits,
            "bit index {index} out of range {}",
            self.len_bits
        );
        let byte = self.bytes[index / 8];
        (byte >> (index % 8)) & 1 == 1
    }

    /// Set bit `index`. Panics if out of range.
    pub fn set(&mut self, index: usize, value: bool) {
        assert!(
            index < self.len_bits,
            "bit index {index} out of range {}",
            self.len_bits
        );
        let slot = &mut self.bytes[index / 8];
        let mask = 1u8 << (index % 8);
        if value {
            *slot |= mask;
        } else {
            *slot &= !mask;
        }
    }

    pub fn push(&mut self, value: bool) {
        let index = self.len_bits;
        if index / 8 >= self.bytes.len() {
            self.bytes.push(0);
        }
        self.len_bits += 1;
        self.set(index, value);
    }

    pub fn iter(&self) -> impl Iterator<Item = bool> + '_ {
        (0..self.len_bits).map(|i| self.get(i))
    }
}

impl From<Vec<u8>> for Payload {
    fn from(bytes: Vec<u8>) -> Self {
        let len_bits = bytes.len().saturating_mul(8);
        Self { bytes, len_bits }
    }
}
