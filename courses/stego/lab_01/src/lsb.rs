//! Least-significant-bit substitution.
//!
//! Walks [`LsbEmbedder::planes`] in order, then samples in row-major order,
//! writing [`LsbEmbedder::bits_per_channel`] LSBs of each `u8` sample.
//! Works on RGB or YCbCr: the plane list is the only color-space coupling.

use crate::colorspace::{ColorSpace, Plane, WorkingImage};
use crate::embedder::{EmbedError, Embedder};
use crate::payload::Payload;

/// LSB embedder parameterized by target planes and bits per sample.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LsbEmbedder {
    /// Planes written/read, in this order.
    pub planes: Vec<Plane>,
    /// Number of least-significant bits used per sample (`1..=8`).
    pub bits_per_channel: u8,
}

impl LsbEmbedder {
    pub fn new(planes: Vec<Plane>, bits_per_channel: u8) -> Result<Self, EmbedError> {
        validate_lsb_params(&planes, bits_per_channel)?;
        Ok(Self {
            planes,
            bits_per_channel,
        })
    }

    pub fn with_default_planes(
        color_space: ColorSpace,
        bits_per_channel: u8,
    ) -> Result<Self, EmbedError> {
        Self::new(color_space.planes().to_vec(), bits_per_channel)
    }

    pub fn capacity_bits(&self, image: &WorkingImage) -> usize {
        todo!(
            "count usable samples on {:?} with {} bit(s)/sample in {}x{}",
            self.planes,
            self.bits_per_channel,
            image.width(),
            image.height()
        )
    }
}

impl Embedder for LsbEmbedder {
    fn embed(&mut self, image: &mut WorkingImage, payload: &Payload) -> Result<(), EmbedError> {
        todo!(
            "LSB-embed {} bits into {:?} ({} bpc, {}x{})",
            payload.len(),
            self.planes,
            self.bits_per_channel,
            image.width(),
            image.height()
        )
    }

    fn extract(&self, image: &WorkingImage, len_bits: usize) -> Payload {
        todo!(
            "LSB-extract {len_bits} bits from {:?} ({} bpc, {}x{})",
            self.planes,
            self.bits_per_channel,
            image.width(),
            image.height()
        )
    }
}

fn validate_lsb_params(planes: &[Plane], bits_per_channel: u8) -> Result<(), EmbedError> {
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
    Ok(())
}
