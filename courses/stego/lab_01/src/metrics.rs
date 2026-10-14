//! Image quality metrics, implemented from scratch (no metrics crate).
//!
//! Pass criteria for the lab: PSNR ≥ 40 dB and SSIM ≥ 0.95.
//! Identical images must yield `PSNR = +∞` (MSE = 0) and `SSIM = 1.0`.

use crate::colorspace::{ColorSpace, WorkingImage};

pub const MIN_PSNR_DB: f64 = 40.0;
pub const MIN_SSIM: f64 = 0.95;

/// Peak signal-to-noise ratio and structural similarity between cover and stego.
#[derive(Clone, Debug, PartialEq)]
pub struct QualityReport {
    /// PSNR in dB. Use [`f64::INFINITY`] when MSE is 0.
    pub psnr: f64,
    /// Mean SSIM, nominally in `[0, 1]`.
    pub ssim: f64,
}

impl QualityReport {
    pub fn new(psnr: f64, ssim: f64) -> Self {
        Self { psnr, ssim }
    }

    pub fn meets_requirements(&self) -> bool {
        self.psnr >= MIN_PSNR_DB && self.ssim >= MIN_SSIM
    }
}

impl std::fmt::Display for QualityReport {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let status = if self.meets_requirements() {
            "PASS"
        } else {
            "FAIL"
        };
        writeln!(f, "PSNR: {:.2} dB", self.psnr)?;
        writeln!(f, "SSIM: {:.6}", self.ssim)?;
        write!(
            f,
            "{status} (require PSNR >= {MIN_PSNR_DB}, SSIM >= {MIN_SSIM})"
        )
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum MetricsError {
    DimensionMismatch,
    ColorSpaceMismatch {
        original: ColorSpace,
        stego: ColorSpace,
    },
    EmptyImage,
}

impl std::fmt::Display for MetricsError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::DimensionMismatch => write!(f, "images have different dimensions"),
            Self::ColorSpaceMismatch { original, stego } => {
                write!(
                    f,
                    "color space mismatch: original {original:?}, stego {stego:?}"
                )
            }
            Self::EmptyImage => write!(f, "cannot score an empty image"),
        }
    }
}

impl std::error::Error for MetricsError {}

/// PSNR over corresponding planes of two images in the same color space.
///
/// `10 * log10(MAX^2 / MSE)` with `MAX = 255`. Return `+∞` when MSE is 0.
pub fn compute_psnr(original: &WorkingImage, stego: &WorkingImage) -> Result<f64, MetricsError> {
    todo!(
        "PSNR between {}x{} {:?} and {}x{} {:?}",
        original.width(),
        original.height(),
        original.color_space(),
        stego.width(),
        stego.height(),
        stego.color_space()
    )
}

/// Mean SSIM between two images in the same color space, from scratch.
///
/// Use the standard 11×11 Gaussian window, `K1 = 0.01`, `K2 = 0.03`, `L = 255`.
/// Luma-only (Y, or Rec. 601 luma from RGB) is acceptable; document the choice.
pub fn compute_ssim(original: &WorkingImage, stego: &WorkingImage) -> Result<f64, MetricsError> {
    todo!(
        "SSIM between {}x{} {:?} and {}x{} {:?}",
        original.width(),
        original.height(),
        original.color_space(),
        stego.width(),
        stego.height(),
        stego.color_space()
    )
}

pub fn evaluate(
    original: &WorkingImage,
    stego: &WorkingImage,
) -> Result<QualityReport, MetricsError> {
    Ok(QualityReport::new(
        compute_psnr(original, stego)?,
        compute_ssim(original, stego)?,
    ))
}
