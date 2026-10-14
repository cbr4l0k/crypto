//! RGB ↔ YCbCr conversion and a plane-oriented working image.
//!
//! Downstream embedders never see BMP layout. They read and write named planes
//! (`R/G/B/A` or `Y/Cb/Cr`, plus optional `A`) as `u8` samples in row-major order.
//!
//! Integer BT.601 full-range YCbCr is the intended conversion (Y, Cb, Cr in 0..=255,
//! chroma offset 128). Implement [`rgb_to_ycbcr`] / [`ycbcr_to_rgb`] from scratch.

use std::collections::BTreeMap;
use std::fmt;

/// Color space of the samples stored in a [`WorkingImage`].
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum ColorSpace {
    Rgb,
    YCbCr,
}

impl ColorSpace {
    /// Primary planes for this space (alpha is optional and not listed).
    pub fn planes(self) -> &'static [Plane] {
        match self {
            Self::Rgb => &[Plane::R, Plane::G, Plane::B],
            Self::YCbCr => &[Plane::Y, Plane::Cb, Plane::Cr],
        }
    }
}

/// Named sample plane. Embedders take a `Vec<Plane>` so they stay color-space-agnostic.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Plane {
    R,
    G,
    B,
    A,
    Y,
    Cb,
    Cr,
}

impl fmt::Display for Plane {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let name = match self {
            Self::R => "R",
            Self::G => "G",
            Self::B => "B",
            Self::A => "A",
            Self::Y => "Y",
            Self::Cb => "Cb",
            Self::Cr => "Cr",
        };
        f.write_str(name)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ColorSpaceError {
    PlaneLengthMismatch {
        plane: Plane,
        expected: usize,
        actual: usize,
    },
    MissingPlane(Plane),
    OutOfBounds {
        x: u32,
        y: u32,
        width: u32,
        height: u32,
    },
}

impl fmt::Display for ColorSpaceError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::PlaneLengthMismatch {
                plane,
                expected,
                actual,
            } => write!(f, "plane {plane} length {actual}, expected {expected}"),
            Self::MissingPlane(plane) => write!(f, "missing plane {plane}"),
            Self::OutOfBounds {
                x,
                y,
                width,
                height,
            } => write!(f, "sample ({x}, {y}) outside {width}x{height}"),
        }
    }
}

impl std::error::Error for ColorSpaceError {}

/// Pixel buffer as named planes. Each plane is `width * height` `u8` samples, row-major.
#[derive(Clone)]
pub struct WorkingImage {
    pub width: u32,
    pub height: u32,
    pub color_space: ColorSpace,
    planes: BTreeMap<Plane, Vec<u8>>,
}

impl fmt::Debug for WorkingImage {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("WorkingImage")
            .field("width", &self.width)
            .field("height", &self.height)
            .field("color_space", &self.color_space)
            .field("planes", &self.planes.keys().collect::<Vec<_>>())
            .finish()
    }
}

impl WorkingImage {
    pub fn width(&self) -> u32 {
        self.width
    }

    pub fn height(&self) -> u32 {
        self.height
    }

    pub fn color_space(&self) -> ColorSpace {
        self.color_space
    }

    pub fn sample_count(&self) -> usize {
        self.width as usize * self.height as usize
    }

    pub fn has_alpha(&self) -> bool {
        self.planes.contains_key(&Plane::A)
    }

    pub fn has_plane(&self, plane: Plane) -> bool {
        self.planes.contains_key(&plane)
    }

    pub fn available_planes(&self) -> impl Iterator<Item = Plane> + '_ {
        self.planes.keys().copied()
    }

    pub fn plane(&self, plane: Plane) -> Option<&[u8]> {
        self.planes.get(&plane).map(Vec::as_slice)
    }

    pub fn plane_mut(&mut self, plane: Plane) -> Option<&mut [u8]> {
        self.planes.get_mut(&plane).map(Vec::as_mut_slice)
    }

    pub fn get_sample(&self, plane: Plane, x: u32, y: u32) -> Option<u8> {
        let idx = self.index(x, y)?;
        self.planes.get(&plane).and_then(|p| p.get(idx).copied())
    }

    pub fn set_sample(
        &mut self,
        plane: Plane,
        x: u32,
        y: u32,
        value: u8,
    ) -> Result<(), ColorSpaceError> {
        let width = self.width;
        let height = self.height;
        let idx = self.index(x, y).ok_or(ColorSpaceError::OutOfBounds {
            x,
            y,
            width,
            height,
        })?;
        let slot = self
            .plane_mut(plane)
            .and_then(|p| p.get_mut(idx))
            .ok_or(ColorSpaceError::MissingPlane(plane))?;
        *slot = value;
        Ok(())
    }

    pub fn from_rgb(
        width: u32,
        height: u32,
        r: Vec<u8>,
        g: Vec<u8>,
        b: Vec<u8>,
        alpha: Option<Vec<u8>>,
    ) -> Result<Self, ColorSpaceError> {
        Self::from_planes(
            width,
            height,
            ColorSpace::Rgb,
            [(Plane::R, r), (Plane::G, g), (Plane::B, b)],
            alpha,
        )
    }

    pub fn from_ycbcr(
        width: u32,
        height: u32,
        y: Vec<u8>,
        cb: Vec<u8>,
        cr: Vec<u8>,
        alpha: Option<Vec<u8>>,
    ) -> Result<Self, ColorSpaceError> {
        Self::from_planes(
            width,
            height,
            ColorSpace::YCbCr,
            [(Plane::Y, y), (Plane::Cb, cb), (Plane::Cr, cr)],
            alpha,
        )
    }

    /// Convert to `target`. Identity (same space) clones; RGB ↔ YCbCr is stubbed.
    /// Alpha is preserved when present.
    pub fn to_color_space(&self, target: ColorSpace) -> Result<Self, ColorSpaceError> {
        if self.color_space == target {
            return Ok(self.clone());
        }
        todo!("convert {:?} -> {:?}", self.color_space, target)
    }

    fn from_planes(
        width: u32,
        height: u32,
        color_space: ColorSpace,
        primary: [(Plane, Vec<u8>); 3],
        alpha: Option<Vec<u8>>,
    ) -> Result<Self, ColorSpaceError> {
        let expected = width as usize * height as usize;
        let mut planes = BTreeMap::new();
        for (plane, data) in primary {
            if data.len() != expected {
                return Err(ColorSpaceError::PlaneLengthMismatch {
                    plane,
                    expected,
                    actual: data.len(),
                });
            }
            planes.insert(plane, data);
        }
        if let Some(a) = alpha {
            if a.len() != expected {
                return Err(ColorSpaceError::PlaneLengthMismatch {
                    plane: Plane::A,
                    expected,
                    actual: a.len(),
                });
            }
            planes.insert(Plane::A, a);
        }
        Ok(Self {
            width,
            height,
            color_space,
            planes,
        })
    }

    fn index(&self, x: u32, y: u32) -> Option<usize> {
        if x < self.width && y < self.height {
            Some(y as usize * self.width as usize + x as usize)
        } else {
            None
        }
    }
}

/// Full-range BT.601: `Y, Cb, Cr` in `0..=255` with chroma offset 128.
pub fn rgb_to_ycbcr(r: u8, g: u8, b: u8) -> (u8, u8, u8) {
    todo!("BT.601 RGB ({r}, {g}, {b}) -> YCbCr")
}

pub fn ycbcr_to_rgb(y: u8, cb: u8, cr: u8) -> (u8, u8, u8) {
    todo!("BT.601 YCbCr ({y}, {cb}, {cr}) -> RGB")
}
