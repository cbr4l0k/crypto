//! Spatial-domain F5: matrix encoding + permutation, no DCT.
//!
//! Classic F5 (Westfeld) permutes DCT coefficients and embeds with a (1, n, k)
//! Hamming code (`n = 2^k - 1`), changing at most one of n coefficients to
//! encode k bits (and shrinking the absolute value rather than flipping a bit).
//!
//! This lab has no JPEG/DCT stage. Apply the same permutation + matrix-encoding
//! core to the same integer plane samples LSB uses (`u8` RGB or YCbCr values).
//! Shrinkage, if you keep it, operates on those sample values (or on their LSBs),
//! not on DCT coefficients.

use crate::colorspace::{ColorSpace, Plane, WorkingImage};
use crate::embedder::{EmbedError, Embedder};
use crate::payload::Payload;

/// F5 embedder: plane selection plus (1, n, k) and permutation parameters.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct F5Embedder {
    /// Planes written/read, in this order.
    pub planes: Vec<Plane>,
    /// Bits of each sample treated as the F5 "coefficient" LSB (`1..=8`).
    pub bits_per_channel: u8,
    /// Seed for the sample permutation (F5's PRNG shuffle).
    pub permutation_seed: u64,
    /// Hamming parameter `k` of the (1, n, k) code. `n = 2^k - 1`.
    pub k: u8,
}

impl F5Embedder {
    pub fn new(
        planes: Vec<Plane>,
        bits_per_channel: u8,
        permutation_seed: u64,
        k: u8,
    ) -> Result<Self, EmbedError> {
        validate_f5_params(&planes, bits_per_channel, k)?;
        Ok(Self {
            planes,
            bits_per_channel,
            permutation_seed,
            k,
        })
    }

    pub fn with_default_planes(
        color_space: ColorSpace,
        bits_per_channel: u8,
        permutation_seed: u64,
        k: u8,
    ) -> Result<Self, EmbedError> {
        Self::new(
            color_space.planes().to_vec(),
            bits_per_channel,
            permutation_seed,
            k,
        )
    }

    /// Codeword length `n = 2^k - 1` of the (1, n, k) Hamming code.
    pub fn n(&self) -> usize {
        (1usize << self.k).saturating_sub(1)
    }

    pub fn capacity_bits(&self, image: &WorkingImage) -> usize {
        todo!(
            "F5 capacity: k={} n={} perm_seed={} planes={:?} {}x{}",
            self.k,
            self.n(),
            self.permutation_seed,
            self.planes,
            image.width(),
            image.height()
        )
    }
}

impl Embedder for F5Embedder {
    fn embed(&mut self, image: &mut WorkingImage, payload: &Payload) -> Result<(), EmbedError> {
        todo!(
            "F5 matrix-encode {} bits (k={}, n={}, perm_seed={}) into {:?} ({}x{})",
            payload.len(),
            self.k,
            self.n(),
            self.permutation_seed,
            self.planes,
            image.width(),
            image.height()
        )
    }

    fn extract(&self, image: &WorkingImage, len_bits: usize) -> Payload {
        todo!(
            "F5-extract {len_bits} bits (k={}, n={}, perm_seed={}, {}x{})",
            self.k,
            self.n(),
            self.permutation_seed,
            image.width(),
            image.height()
        )
    }
}

fn validate_f5_params(planes: &[Plane], bits_per_channel: u8, k: u8) -> Result<(), EmbedError> {
    if planes.is_empty() {
        return Err(EmbedError::InvalidParameter {
            name: "planes",
            reason: "at least one plane is required",
        });
    }
    if !(1..=8).contains(&bits_per_channel) {
        return Err(EmbedError::InvalidParameter {
            name: "bits_per_channel",
            reason: "must be 1..=8",
        });
    }
    if k == 0 || k > 8 {
        return Err(EmbedError::InvalidParameter {
            name: "k",
            reason: "F5 Hamming k must be 1..=8 (n = 2^k - 1)",
        });
    }
    Ok(())
}
