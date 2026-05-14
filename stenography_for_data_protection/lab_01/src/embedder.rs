//! Shared embedding interface for LSB and F5.

use crate::colorspace::{Plane, WorkingImage};
use crate::payload::Payload;

/// Errors from [`Embedder::embed`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum EmbedError {
    PayloadTooLarge {
        capacity_bits: usize,
        payload_bits: usize,
    },
    MissingPlane(Plane),
    InvalidParameter {
        name: &'static str,
        reason: &'static str,
    },
}

impl std::fmt::Display for EmbedError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::PayloadTooLarge {
                capacity_bits,
                payload_bits,
            } => write!(
                f,
                "payload is {payload_bits} bits, capacity is {capacity_bits} bits"
            ),
            Self::MissingPlane(plane) => write!(f, "image has no plane {plane}"),
            Self::InvalidParameter { name, reason } => {
                write!(f, "invalid parameter {name}: {reason}")
            }
        }
    }
}

impl std::error::Error for EmbedError {}

/// In-place embedding / extraction on a [`WorkingImage`].
///
/// `embed` takes `&mut self` so F5 can cache a permutation if needed.
/// `extract` is `&self` and must be reproducible from the embedder's public
/// fields (planes, bits-per-channel, F5 `k` and permutation seed).
pub trait Embedder {
    fn embed(&mut self, image: &mut WorkingImage, payload: &Payload) -> Result<(), EmbedError>;

    fn extract(&self, image: &WorkingImage, len_bits: usize) -> Payload;
}
