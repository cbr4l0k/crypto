//! BMP steganography lab: LSB substitution and spatial-domain F5.
//!
//! Algorithms are intentionally stubbed (`todo!()`). Fill them in per the
//! assignment; the types, module boundaries, and CLI pipeline are already wired.
//!
//! Supported containers: 24-bit RGB and 32-bit RGBA BMP. Embedding runs in
//! either RGB or YCbCr, so the four method × color-space combinations are
//! LSB-RGB, LSB-YCbCr, F5-RGB, and F5-YCbCr.

pub mod bmp;
pub mod colorspace;
pub mod embedder;
pub mod f5;
pub mod lsb;
pub mod metrics;
pub mod payload;

use std::path::Path;

pub use bmp::{BmpError, BmpImage, FileHeader, InfoHeader};
pub use colorspace::{ColorSpace, ColorSpaceError, Plane, WorkingImage};
pub use embedder::{EmbedError, Embedder};
pub use f5::F5Embedder;
pub use lsb::LsbEmbedder;
pub use metrics::{MetricsError, QualityReport, compute_psnr, compute_ssim, evaluate};
pub use payload::Payload;

/// Embedding method selected by the CLI.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Method {
    Lsb,
    F5,
}

/// Parameters for [`embed_bmp`].
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EmbedConfig {
    pub color_space: ColorSpace,
    pub method: Method,
    pub payload_bits: usize,
    pub seed: u64,
    /// Least-significant bits used per sample (typically 1).
    pub bits_per_channel: u8,
    /// Hamming parameter `k` of the F5 (1, n, k) code (`n = 2^k - 1`). Ignored for LSB.
    pub f5_k: u8,
    /// F5 permutation seed. When `None`, [`Self::seed`] is reused.
    pub permutation_seed: Option<u64>,
}

/// Top-level error for the embed pipeline.
#[derive(Debug)]
pub enum Error {
    Bmp(BmpError),
    Embed(EmbedError),
    ColorSpace(ColorSpaceError),
    Metrics(MetricsError),
}

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Bmp(e) => write!(f, "bmp: {e}"),
            Self::Embed(e) => write!(f, "embed: {e}"),
            Self::ColorSpace(e) => write!(f, "color space: {e}"),
            Self::Metrics(e) => write!(f, "metrics: {e}"),
        }
    }
}

impl std::error::Error for Error {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Bmp(e) => Some(e),
            Self::Embed(e) => Some(e),
            Self::ColorSpace(e) => Some(e),
            Self::Metrics(e) => Some(e),
        }
    }
}

impl From<BmpError> for Error {
    fn from(value: BmpError) -> Self {
        Self::Bmp(value)
    }
}

impl From<EmbedError> for Error {
    fn from(value: EmbedError) -> Self {
        Self::Embed(value)
    }
}

impl From<ColorSpaceError> for Error {
    fn from(value: ColorSpaceError) -> Self {
        Self::ColorSpace(value)
    }
}

impl From<MetricsError> for Error {
    fn from(value: MetricsError) -> Self {
        Self::Metrics(value)
    }
}

/// Load a cover BMP, embed a seeded payload, write the stego BMP, and score quality.
///
/// Pipeline:
/// 1. Parse the cover as [`BmpImage`] and unpack to an RGB [`WorkingImage`].
/// 2. Convert to [`EmbedConfig::color_space`] if needed.
/// 3. Generate [`Payload`] from `seed` / `payload_bits`.
/// 4. Run LSB or F5 in place.
/// 5. Convert back to RGB, pack into a BMP (keeping the cover headers), and write it.
/// 6. Compute PSNR/SSIM between the original and reconstructed RGB images.
pub fn embed_bmp(
    input: impl AsRef<Path>,
    output: impl AsRef<Path>,
    config: &EmbedConfig,
) -> Result<QualityReport, Error> {
    let cover = BmpImage::read(input)?;
    let original = cover.to_working_image()?;
    let mut working = original.to_color_space(config.color_space)?;
    let payload = Payload::generate(config.seed, config.payload_bits);

    match config.method {
        Method::Lsb => {
            let mut embedder =
                LsbEmbedder::with_default_planes(config.color_space, config.bits_per_channel)?;
            embedder.embed(&mut working, &payload)?;
        }
        Method::F5 => {
            let permutation_seed = config.permutation_seed.unwrap_or(config.seed);
            let mut embedder = F5Embedder::with_default_planes(
                config.color_space,
                config.bits_per_channel,
                permutation_seed,
                config.f5_k,
            )?;
            embedder.embed(&mut working, &payload)?;
        }
    }

    let rgb = working.to_color_space(ColorSpace::Rgb)?;
    let stego = cover.apply_working_image(&rgb)?;
    stego.write(output)?;
    Ok(evaluate(&original, &rgb)?)
}
