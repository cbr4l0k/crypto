//! BMP container: file header + DIB header + raw pixel buffer.
//!
//! No external BMP crate. Own the on-disk layout:
//! - `BITMAPFILEHEADER` (14 bytes), signature `BM`
//! - one of the four Windows DIB headers:
//!   - `BITMAPCOREHEADER` (12 bytes)
//!   - `BITMAPINFOHEADER` (40 bytes)
//!   - `BITMAPV4HEADER` (108 bytes)
//!   - `BITMAPV5HEADER` (124 bytes)
//! - pixel array: BGR (24-bit) or BGRA (32-bit), rows padded to 4 bytes
//! - positive `height` means bottom-up rows (standard BMP)
//!
//! Pixel decoding/encoding is still limited to `BI_RGB` (0). Header definitions
//! are provided for all four Windows bitmap header types.

use core::{convert::TryInto, result::Result, usize};
use std::path::Path;

use crate::colorspace::{ColorSpace, ColorSpaceError, WorkingImage};

pub const FILE_HEADER_SIZE: u32 = 14;
pub const CORE_HEADER_SIZE: u32 = 12;
pub const INFO_HEADER_SIZE: u32 = 40;
pub const V4_HEADER_SIZE: u32 = 108;
pub const V5_HEADER_SIZE: u32 = 124;
pub const BI_RGB: u32 = 0;

/// On-disk `BITMAPFILEHEADER` (14 bytes).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FileHeader {
    /// Must be `b"BM"`.
    pub signature: [u8; 2],
    pub file_size: u32,
    pub reserved1: u16,
    pub reserved2: u16,
    /// Offset from file start to the pixel array.
    pub pixel_offset: u32,
}

impl FileHeader {
    const SIGNATURE: std::ops::Range<usize> = 0..2;
    const FILE_SIZE: std::ops::Range<usize> = 2..6;
    const RESERVED1: std::ops::Range<usize> = 6..8;
    const RESERVED2: std::ops::Range<usize> = 8..10;
    const PIXEL_OFFSET: std::ops::Range<usize> = 10..14;

    fn from_bytes(bytes: &[u8; FILE_HEADER_SIZE as usize]) -> Result<Self, BmpError> {
        let signature = bytes[Self::SIGNATURE].try_into().unwrap();

        let file_size = u32::from_le_bytes(bytes[Self::FILE_SIZE].try_into().unwrap());

        let reserved1 = u16::from_le_bytes(bytes[Self::RESERVED1].try_into().unwrap());

        let reserved2 = u16::from_le_bytes(bytes[Self::RESERVED2].try_into().unwrap());

        let pixel_offset = u32::from_le_bytes(bytes[Self::PIXEL_OFFSET].try_into().unwrap());

        Ok(Self {
            signature,
            file_size,
            reserved1,
            reserved2,
            pixel_offset,
        })
    }

    fn to_bytes(&self) -> [u8; FILE_HEADER_SIZE as usize] {
        let mut bytes = [0u8; 14];

        bytes[Self::SIGNATURE].copy_from_slice(&self.signature);
        bytes[Self::FILE_SIZE].copy_from_slice(&self.file_size.to_le_bytes());
        bytes[Self::RESERVED1].copy_from_slice(&self.reserved1.to_le_bytes());
        bytes[Self::RESERVED2].copy_from_slice(&self.reserved1.to_le_bytes());
        bytes[Self::PIXEL_OFFSET].copy_from_slice(&self.pixel_offset.to_le_bytes());

        bytes
    }
}

/// On-disk `BITMAPCOREHEADER` (12 bytes).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CoreHeader {
    pub header_size: u32,
    pub width: u16,
    pub height: u16,
    pub planes: u16,
    pub bits_per_pixel: u16,
}

impl CoreHeader {
    const HEADER_SIZE: std::ops::Range<usize> = 0..4;
    const WIDTH: std::ops::Range<usize> = 4..6;
    const HEIGHT: std::ops::Range<usize> = 6..8;
    const PLANES: std::ops::Range<usize> = 8..10;
    const BITS_PER_PIXEL: std::ops::Range<usize> = 10..12;

    fn from_bytes(bytes: &[u8; CORE_HEADER_SIZE as usize]) -> Result<Self, BmpError> {
        Ok(Self {
            header_size: u32::from_le_bytes(bytes[Self::HEADER_SIZE].try_into().unwrap()),
            width: u16::from_le_bytes(bytes[Self::WIDTH].try_into().unwrap()),
            height: u16::from_le_bytes(bytes[Self::HEIGHT].try_into().unwrap()),
            planes: u16::from_le_bytes(bytes[Self::PLANES].try_into().unwrap()),
            bits_per_pixel: u16::from_le_bytes(bytes[Self::BITS_PER_PIXEL].try_into().unwrap()),
        })
    }

    fn to_bytes(&self) -> [u8; CORE_HEADER_SIZE as usize] {
        let mut bytes = [0u8; CORE_HEADER_SIZE as usize];
        bytes[Self::HEADER_SIZE].copy_from_slice(&self.header_size.to_le_bytes());
        bytes[Self::WIDTH].copy_from_slice(&self.width.to_le_bytes());
        bytes[Self::HEIGHT].copy_from_slice(&self.height.to_le_bytes());
        bytes[Self::PLANES].copy_from_slice(&self.planes.to_le_bytes());
        bytes[Self::BITS_PER_PIXEL].copy_from_slice(&self.bits_per_pixel.to_le_bytes());
        bytes
    }

    pub fn pixel_width(&self) -> u32 {
        self.width as u32
    }

    pub fn pixel_height(&self) -> u32 {
        self.height as u32
    }

    pub fn is_bottom_up(&self) -> bool {
        true
    }

    pub fn has_alpha(&self) -> bool {
        false
    }

    pub fn row_stride(&self) -> usize {
        let bits = self.pixel_width() as usize * self.bits_per_pixel as usize;
        bits.div_ceil(32) * 4
    }
}

/// On-disk `BITMAPINFOHEADER` (40 bytes).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct InfoHeader {
    pub header_size: u32,
    pub width: i32,
    /// Positive = bottom-up; negative = top-down.
    pub height: i32,
    pub planes: u16,
    /// 24 (BGR) or 32 (BGRA).
    pub bits_per_pixel: u16,
    pub compression: u32,
    pub image_size: u32,
    pub x_pixels_per_meter: i32,
    pub y_pixels_per_meter: i32,
    pub colors_used: u32,
    pub colors_important: u32,
}

impl InfoHeader {
    const HEADER_SIZE: std::ops::Range<usize> = 0..4;
    const WIDTH: std::ops::Range<usize> = 4..8;
    const HEIGHT: std::ops::Range<usize> = 8..12;
    const PLANES: std::ops::Range<usize> = 12..14;
    const BITS_PER_PIXEL: std::ops::Range<usize> = 14..16;
    const COMPRESSION: std::ops::Range<usize> = 16..20;
    const IMAGE_SIZE: std::ops::Range<usize> = 20..24;
    const X_PIXELS_PER_METER: std::ops::Range<usize> = 24..28;
    const Y_PIXELS_PER_METER: std::ops::Range<usize> = 28..32;
    const COLORS_USED: std::ops::Range<usize> = 32..36;
    const COLORS_IMPORTANT: std::ops::Range<usize> = 36..40;

    fn from_bytes(bytes: &[u8; INFO_HEADER_SIZE as usize]) -> Result<Self, BmpError> {
        let header_size = u32::from_le_bytes(bytes[Self::HEADER_SIZE].try_into().unwrap());
        let width = i32::from_le_bytes(bytes[Self::WIDTH].try_into().unwrap());
        let height = i32::from_le_bytes(bytes[Self::HEIGHT].try_into().unwrap());
        let planes = u16::from_le_bytes(bytes[Self::PLANES].try_into().unwrap());
        let bits_per_pixel = u16::from_le_bytes(bytes[Self::BITS_PER_PIXEL].try_into().unwrap());
        let compression = u32::from_le_bytes(bytes[Self::COMPRESSION].try_into().unwrap());
        let image_size = u32::from_le_bytes(bytes[Self::IMAGE_SIZE].try_into().unwrap());
        let x_pixels_per_meter =
            i32::from_le_bytes(bytes[Self::X_PIXELS_PER_METER].try_into().unwrap());
        let y_pixels_per_meter =
            i32::from_le_bytes(bytes[Self::Y_PIXELS_PER_METER].try_into().unwrap());
        let colors_used = u32::from_le_bytes(bytes[Self::COLORS_USED].try_into().unwrap());
        let colors_important =
            u32::from_le_bytes(bytes[Self::COLORS_IMPORTANT].try_into().unwrap());

        Ok(Self {
            header_size,
            width,
            height,
            planes,
            bits_per_pixel,
            compression,
            image_size,
            x_pixels_per_meter,
            y_pixels_per_meter,
            colors_used,
            colors_important,
        })
    }

    fn to_bytes(&self) -> [u8; INFO_HEADER_SIZE as usize] {
        let mut bytes = [0u8; 40];

        bytes[Self::HEADER_SIZE].copy_from_slice(&self.header_size.to_le_bytes());
        bytes[Self::WIDTH].copy_from_slice(&self.width.to_le_bytes());
        bytes[Self::HEIGHT].copy_from_slice(&self.height.to_le_bytes());
        bytes[Self::PLANES].copy_from_slice(&self.planes.to_le_bytes());
        bytes[Self::BITS_PER_PIXEL].copy_from_slice(&self.bits_per_pixel.to_le_bytes());
        bytes[Self::COMPRESSION].copy_from_slice(&self.compression.to_le_bytes());
        bytes[Self::IMAGE_SIZE].copy_from_slice(&self.image_size.to_le_bytes());
        bytes[Self::X_PIXELS_PER_METER].copy_from_slice(&self.x_pixels_per_meter.to_le_bytes());
        bytes[Self::Y_PIXELS_PER_METER].copy_from_slice(&self.y_pixels_per_meter.to_le_bytes());
        bytes[Self::COLORS_USED].copy_from_slice(&self.colors_used.to_le_bytes());
        bytes[Self::COLORS_IMPORTANT].copy_from_slice(&self.colors_important.to_le_bytes());

        bytes
    }

    pub fn pixel_width(&self) -> u32 {
        self.width.unsigned_abs()
    }

    pub fn pixel_height(&self) -> u32 {
        self.height.unsigned_abs()
    }

    pub fn is_bottom_up(&self) -> bool {
        self.height > 0
    }

    pub fn has_alpha(&self) -> bool {
        self.bits_per_pixel == 32
    }

    /// Bytes per row, aligned to a 4-byte boundary: `ceil(width * bpp / 32) * 4`.
    pub fn row_stride(&self) -> usize {
        let bits = self.pixel_width() as usize * self.bits_per_pixel as usize;
        bits.div_ceil(32) * 4
    }
}

/// Signed 2.30 fixed-point XYZ coordinate used by Windows bitmap color-space headers.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CieXyz {
    pub x: i32,
    pub y: i32,
    pub z: i32,
}

impl CieXyz {
    fn from_bytes(bytes: &[u8; 12]) -> Self {
        Self {
            x: i32::from_le_bytes(bytes[0..4].try_into().unwrap()),
            y: i32::from_le_bytes(bytes[4..8].try_into().unwrap()),
            z: i32::from_le_bytes(bytes[8..12].try_into().unwrap()),
        }
    }

    fn to_bytes(self) -> [u8; 12] {
        let mut bytes = [0u8; 12];
        bytes[0..4].copy_from_slice(&self.x.to_le_bytes());
        bytes[4..8].copy_from_slice(&self.y.to_le_bytes());
        bytes[8..12].copy_from_slice(&self.z.to_le_bytes());
        bytes
    }
}

/// Windows `CIEXYZTRIPLE`: red, green, and blue CIE XYZ endpoints.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CieXyzTriple {
    pub red: CieXyz,
    pub green: CieXyz,
    pub blue: CieXyz,
}

impl CieXyzTriple {
    fn from_bytes(bytes: &[u8; 36]) -> Self {
        Self {
            red: CieXyz::from_bytes(bytes[0..12].try_into().unwrap()),
            green: CieXyz::from_bytes(bytes[12..24].try_into().unwrap()),
            blue: CieXyz::from_bytes(bytes[24..36].try_into().unwrap()),
        }
    }

    fn to_bytes(self) -> [u8; 36] {
        let mut bytes = [0u8; 36];
        bytes[0..12].copy_from_slice(&self.red.to_bytes());
        bytes[12..24].copy_from_slice(&self.green.to_bytes());
        bytes[24..36].copy_from_slice(&self.blue.to_bytes());
        bytes
    }
}

/// On-disk `BITMAPV4HEADER` (108 bytes).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct V4Header {
    pub header_size: u32,
    pub width: i32,
    pub height: i32,
    pub planes: u16,
    pub bits_per_pixel: u16,
    pub compression: u32,
    pub image_size: u32,
    pub x_pixels_per_meter: i32,
    pub y_pixels_per_meter: i32,
    pub colors_used: u32,
    pub colors_important: u32,
    pub red_mask: u32,
    pub green_mask: u32,
    pub blue_mask: u32,
    pub alpha_mask: u32,
    pub color_space_type: u32,
    pub endpoints: CieXyzTriple,
    pub gamma_red: u32,
    pub gamma_green: u32,
    pub gamma_blue: u32,
}

impl V4Header {
    const HEADER_SIZE: std::ops::Range<usize> = 0..4;
    const WIDTH: std::ops::Range<usize> = 4..8;
    const HEIGHT: std::ops::Range<usize> = 8..12;
    const PLANES: std::ops::Range<usize> = 12..14;
    const BITS_PER_PIXEL: std::ops::Range<usize> = 14..16;
    const COMPRESSION: std::ops::Range<usize> = 16..20;
    const IMAGE_SIZE: std::ops::Range<usize> = 20..24;
    const X_PIXELS_PER_METER: std::ops::Range<usize> = 24..28;
    const Y_PIXELS_PER_METER: std::ops::Range<usize> = 28..32;
    const COLORS_USED: std::ops::Range<usize> = 32..36;
    const COLORS_IMPORTANT: std::ops::Range<usize> = 36..40;
    const RED_MASK: std::ops::Range<usize> = 40..44;
    const GREEN_MASK: std::ops::Range<usize> = 44..48;
    const BLUE_MASK: std::ops::Range<usize> = 48..52;
    const ALPHA_MASK: std::ops::Range<usize> = 52..56;
    const COLOR_SPACE_TYPE: std::ops::Range<usize> = 56..60;
    const ENDPOINTS: std::ops::Range<usize> = 60..96;
    const GAMMA_RED: std::ops::Range<usize> = 96..100;
    const GAMMA_GREEN: std::ops::Range<usize> = 100..104;
    const GAMMA_BLUE: std::ops::Range<usize> = 104..108;

    fn from_bytes(bytes: &[u8; V4_HEADER_SIZE as usize]) -> Result<Self, BmpError> {
        Ok(Self {
            header_size: u32::from_le_bytes(bytes[Self::HEADER_SIZE].try_into().unwrap()),
            width: i32::from_le_bytes(bytes[Self::WIDTH].try_into().unwrap()),
            height: i32::from_le_bytes(bytes[Self::HEIGHT].try_into().unwrap()),
            planes: u16::from_le_bytes(bytes[Self::PLANES].try_into().unwrap()),
            bits_per_pixel: u16::from_le_bytes(bytes[Self::BITS_PER_PIXEL].try_into().unwrap()),
            compression: u32::from_le_bytes(bytes[Self::COMPRESSION].try_into().unwrap()),
            image_size: u32::from_le_bytes(bytes[Self::IMAGE_SIZE].try_into().unwrap()),
            x_pixels_per_meter: i32::from_le_bytes(
                bytes[Self::X_PIXELS_PER_METER].try_into().unwrap(),
            ),
            y_pixels_per_meter: i32::from_le_bytes(
                bytes[Self::Y_PIXELS_PER_METER].try_into().unwrap(),
            ),
            colors_used: u32::from_le_bytes(bytes[Self::COLORS_USED].try_into().unwrap()),
            colors_important: u32::from_le_bytes(bytes[Self::COLORS_IMPORTANT].try_into().unwrap()),
            red_mask: u32::from_le_bytes(bytes[Self::RED_MASK].try_into().unwrap()),
            green_mask: u32::from_le_bytes(bytes[Self::GREEN_MASK].try_into().unwrap()),
            blue_mask: u32::from_le_bytes(bytes[Self::BLUE_MASK].try_into().unwrap()),
            alpha_mask: u32::from_le_bytes(bytes[Self::ALPHA_MASK].try_into().unwrap()),
            color_space_type: u32::from_le_bytes(bytes[Self::COLOR_SPACE_TYPE].try_into().unwrap()),
            endpoints: CieXyzTriple::from_bytes(bytes[Self::ENDPOINTS].try_into().unwrap()),
            gamma_red: u32::from_le_bytes(bytes[Self::GAMMA_RED].try_into().unwrap()),
            gamma_green: u32::from_le_bytes(bytes[Self::GAMMA_GREEN].try_into().unwrap()),
            gamma_blue: u32::from_le_bytes(bytes[Self::GAMMA_BLUE].try_into().unwrap()),
        })
    }

    fn to_bytes(&self) -> [u8; V4_HEADER_SIZE as usize] {
        let mut bytes = [0u8; V4_HEADER_SIZE as usize];
        bytes[Self::HEADER_SIZE].copy_from_slice(&self.header_size.to_le_bytes());
        bytes[Self::WIDTH].copy_from_slice(&self.width.to_le_bytes());
        bytes[Self::HEIGHT].copy_from_slice(&self.height.to_le_bytes());
        bytes[Self::PLANES].copy_from_slice(&self.planes.to_le_bytes());
        bytes[Self::BITS_PER_PIXEL].copy_from_slice(&self.bits_per_pixel.to_le_bytes());
        bytes[Self::COMPRESSION].copy_from_slice(&self.compression.to_le_bytes());
        bytes[Self::IMAGE_SIZE].copy_from_slice(&self.image_size.to_le_bytes());
        bytes[Self::X_PIXELS_PER_METER].copy_from_slice(&self.x_pixels_per_meter.to_le_bytes());
        bytes[Self::Y_PIXELS_PER_METER].copy_from_slice(&self.y_pixels_per_meter.to_le_bytes());
        bytes[Self::COLORS_USED].copy_from_slice(&self.colors_used.to_le_bytes());
        bytes[Self::COLORS_IMPORTANT].copy_from_slice(&self.colors_important.to_le_bytes());
        bytes[Self::RED_MASK].copy_from_slice(&self.red_mask.to_le_bytes());
        bytes[Self::GREEN_MASK].copy_from_slice(&self.green_mask.to_le_bytes());
        bytes[Self::BLUE_MASK].copy_from_slice(&self.blue_mask.to_le_bytes());
        bytes[Self::ALPHA_MASK].copy_from_slice(&self.alpha_mask.to_le_bytes());
        bytes[Self::COLOR_SPACE_TYPE].copy_from_slice(&self.color_space_type.to_le_bytes());
        bytes[Self::ENDPOINTS].copy_from_slice(&self.endpoints.to_bytes());
        bytes[Self::GAMMA_RED].copy_from_slice(&self.gamma_red.to_le_bytes());
        bytes[Self::GAMMA_GREEN].copy_from_slice(&self.gamma_green.to_le_bytes());
        bytes[Self::GAMMA_BLUE].copy_from_slice(&self.gamma_blue.to_le_bytes());
        bytes
    }

    pub fn pixel_width(&self) -> u32 {
        self.width.unsigned_abs()
    }

    pub fn pixel_height(&self) -> u32 {
        self.height.unsigned_abs()
    }

    pub fn is_bottom_up(&self) -> bool {
        self.height > 0
    }

    pub fn has_alpha(&self) -> bool {
        self.bits_per_pixel == 32
    }

    pub fn row_stride(&self) -> usize {
        let bits = self.pixel_width() as usize * self.bits_per_pixel as usize;
        bits.div_ceil(32) * 4
    }
}

/// On-disk `BITMAPV5HEADER` (124 bytes).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct V5Header {
    pub header_size: u32,
    pub width: i32,
    pub height: i32,
    pub planes: u16,
    pub bits_per_pixel: u16,
    pub compression: u32,
    pub image_size: u32,
    pub x_pixels_per_meter: i32,
    pub y_pixels_per_meter: i32,
    pub colors_used: u32,
    pub colors_important: u32,
    pub red_mask: u32,
    pub green_mask: u32,
    pub blue_mask: u32,
    pub alpha_mask: u32,
    pub color_space_type: u32,
    pub endpoints: CieXyzTriple,
    pub gamma_red: u32,
    pub gamma_green: u32,
    pub gamma_blue: u32,
    pub intent: u32,
    /// Byte offset from the beginning of this `BITMAPV5HEADER` to profile data.
    pub profile_data: u32,
    pub profile_size: u32,
    pub reserved: u32,
}

impl V5Header {
    const HEADER_SIZE: std::ops::Range<usize> = 0..4;
    const WIDTH: std::ops::Range<usize> = 4..8;
    const HEIGHT: std::ops::Range<usize> = 8..12;
    const PLANES: std::ops::Range<usize> = 12..14;
    const BITS_PER_PIXEL: std::ops::Range<usize> = 14..16;
    const COMPRESSION: std::ops::Range<usize> = 16..20;
    const IMAGE_SIZE: std::ops::Range<usize> = 20..24;
    const X_PIXELS_PER_METER: std::ops::Range<usize> = 24..28;
    const Y_PIXELS_PER_METER: std::ops::Range<usize> = 28..32;
    const COLORS_USED: std::ops::Range<usize> = 32..36;
    const COLORS_IMPORTANT: std::ops::Range<usize> = 36..40;
    const RED_MASK: std::ops::Range<usize> = 40..44;
    const GREEN_MASK: std::ops::Range<usize> = 44..48;
    const BLUE_MASK: std::ops::Range<usize> = 48..52;
    const ALPHA_MASK: std::ops::Range<usize> = 52..56;
    const COLOR_SPACE_TYPE: std::ops::Range<usize> = 56..60;
    const ENDPOINTS: std::ops::Range<usize> = 60..96;
    const GAMMA_RED: std::ops::Range<usize> = 96..100;
    const GAMMA_GREEN: std::ops::Range<usize> = 100..104;
    const GAMMA_BLUE: std::ops::Range<usize> = 104..108;
    const INTENT: std::ops::Range<usize> = 108..112;
    const PROFILE_DATA: std::ops::Range<usize> = 112..116;
    const PROFILE_SIZE: std::ops::Range<usize> = 116..120;
    const RESERVED: std::ops::Range<usize> = 120..124;

    fn from_bytes(bytes: &[u8; V5_HEADER_SIZE as usize]) -> Result<Self, BmpError> {
        Ok(Self {
            header_size: u32::from_le_bytes(bytes[Self::HEADER_SIZE].try_into().unwrap()),
            width: i32::from_le_bytes(bytes[Self::WIDTH].try_into().unwrap()),
            height: i32::from_le_bytes(bytes[Self::HEIGHT].try_into().unwrap()),
            planes: u16::from_le_bytes(bytes[Self::PLANES].try_into().unwrap()),
            bits_per_pixel: u16::from_le_bytes(bytes[Self::BITS_PER_PIXEL].try_into().unwrap()),
            compression: u32::from_le_bytes(bytes[Self::COMPRESSION].try_into().unwrap()),
            image_size: u32::from_le_bytes(bytes[Self::IMAGE_SIZE].try_into().unwrap()),
            x_pixels_per_meter: i32::from_le_bytes(
                bytes[Self::X_PIXELS_PER_METER].try_into().unwrap(),
            ),
            y_pixels_per_meter: i32::from_le_bytes(
                bytes[Self::Y_PIXELS_PER_METER].try_into().unwrap(),
            ),
            colors_used: u32::from_le_bytes(bytes[Self::COLORS_USED].try_into().unwrap()),
            colors_important: u32::from_le_bytes(bytes[Self::COLORS_IMPORTANT].try_into().unwrap()),
            red_mask: u32::from_le_bytes(bytes[Self::RED_MASK].try_into().unwrap()),
            green_mask: u32::from_le_bytes(bytes[Self::GREEN_MASK].try_into().unwrap()),
            blue_mask: u32::from_le_bytes(bytes[Self::BLUE_MASK].try_into().unwrap()),
            alpha_mask: u32::from_le_bytes(bytes[Self::ALPHA_MASK].try_into().unwrap()),
            color_space_type: u32::from_le_bytes(bytes[Self::COLOR_SPACE_TYPE].try_into().unwrap()),
            endpoints: CieXyzTriple::from_bytes(bytes[Self::ENDPOINTS].try_into().unwrap()),
            gamma_red: u32::from_le_bytes(bytes[Self::GAMMA_RED].try_into().unwrap()),
            gamma_green: u32::from_le_bytes(bytes[Self::GAMMA_GREEN].try_into().unwrap()),
            gamma_blue: u32::from_le_bytes(bytes[Self::GAMMA_BLUE].try_into().unwrap()),
            intent: u32::from_le_bytes(bytes[Self::INTENT].try_into().unwrap()),
            profile_data: u32::from_le_bytes(bytes[Self::PROFILE_DATA].try_into().unwrap()),
            profile_size: u32::from_le_bytes(bytes[Self::PROFILE_SIZE].try_into().unwrap()),
            reserved: u32::from_le_bytes(bytes[Self::RESERVED].try_into().unwrap()),
        })
    }

    fn to_bytes(&self) -> [u8; V5_HEADER_SIZE as usize] {
        let mut bytes = [0u8; V5_HEADER_SIZE as usize];
        bytes[Self::HEADER_SIZE].copy_from_slice(&self.header_size.to_le_bytes());
        bytes[Self::WIDTH].copy_from_slice(&self.width.to_le_bytes());
        bytes[Self::HEIGHT].copy_from_slice(&self.height.to_le_bytes());
        bytes[Self::PLANES].copy_from_slice(&self.planes.to_le_bytes());
        bytes[Self::BITS_PER_PIXEL].copy_from_slice(&self.bits_per_pixel.to_le_bytes());
        bytes[Self::COMPRESSION].copy_from_slice(&self.compression.to_le_bytes());
        bytes[Self::IMAGE_SIZE].copy_from_slice(&self.image_size.to_le_bytes());
        bytes[Self::X_PIXELS_PER_METER].copy_from_slice(&self.x_pixels_per_meter.to_le_bytes());
        bytes[Self::Y_PIXELS_PER_METER].copy_from_slice(&self.y_pixels_per_meter.to_le_bytes());
        bytes[Self::COLORS_USED].copy_from_slice(&self.colors_used.to_le_bytes());
        bytes[Self::COLORS_IMPORTANT].copy_from_slice(&self.colors_important.to_le_bytes());
        bytes[Self::RED_MASK].copy_from_slice(&self.red_mask.to_le_bytes());
        bytes[Self::GREEN_MASK].copy_from_slice(&self.green_mask.to_le_bytes());
        bytes[Self::BLUE_MASK].copy_from_slice(&self.blue_mask.to_le_bytes());
        bytes[Self::ALPHA_MASK].copy_from_slice(&self.alpha_mask.to_le_bytes());
        bytes[Self::COLOR_SPACE_TYPE].copy_from_slice(&self.color_space_type.to_le_bytes());
        bytes[Self::ENDPOINTS].copy_from_slice(&self.endpoints.to_bytes());
        bytes[Self::GAMMA_RED].copy_from_slice(&self.gamma_red.to_le_bytes());
        bytes[Self::GAMMA_GREEN].copy_from_slice(&self.gamma_green.to_le_bytes());
        bytes[Self::GAMMA_BLUE].copy_from_slice(&self.gamma_blue.to_le_bytes());
        bytes[Self::INTENT].copy_from_slice(&self.intent.to_le_bytes());
        bytes[Self::PROFILE_DATA].copy_from_slice(&self.profile_data.to_le_bytes());
        bytes[Self::PROFILE_SIZE].copy_from_slice(&self.profile_size.to_le_bytes());
        bytes[Self::RESERVED].copy_from_slice(&self.reserved.to_le_bytes());
        bytes
    }

    pub fn pixel_width(&self) -> u32 {
        self.width.unsigned_abs()
    }

    pub fn pixel_height(&self) -> u32 {
        self.height.unsigned_abs()
    }

    pub fn is_bottom_up(&self) -> bool {
        self.height > 0
    }

    pub fn has_alpha(&self) -> bool {
        self.bits_per_pixel == 32
    }

    pub fn row_stride(&self) -> usize {
        let bits = self.pixel_width() as usize * self.bits_per_pixel as usize;
        bits.div_ceil(32) * 4
    }
}

/// Any of the four Windows bitmap/DIB header structures.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum DibHeader {
    Core(CoreHeader),
    Info(InfoHeader),
    V4(V4Header),
    V5(V5Header),
}

impl DibHeader {
    /// Read the first DWORD and parse the corresponding Windows DIB header.
    fn from_bytes(bytes: &[u8]) -> Result<Self, BmpError> {
        if bytes.len() < 4 {
            return Err(BmpError::Truncated);
        }

        let header_size = u32::from_le_bytes(bytes[0..4].try_into().unwrap());

        match header_size {
            CORE_HEADER_SIZE => {
                if bytes.len() < CORE_HEADER_SIZE as usize {
                    return Err(BmpError::Truncated);
                }
                let raw: &[u8; CORE_HEADER_SIZE as usize] =
                    bytes[..CORE_HEADER_SIZE as usize].try_into().unwrap();
                Ok(Self::Core(CoreHeader::from_bytes(raw)?))
            }
            INFO_HEADER_SIZE => {
                if bytes.len() < INFO_HEADER_SIZE as usize {
                    return Err(BmpError::Truncated);
                }
                let raw: &[u8; INFO_HEADER_SIZE as usize] =
                    bytes[..INFO_HEADER_SIZE as usize].try_into().unwrap();
                Ok(Self::Info(InfoHeader::from_bytes(raw)?))
            }
            V4_HEADER_SIZE => {
                if bytes.len() < V4_HEADER_SIZE as usize {
                    return Err(BmpError::Truncated);
                }
                let raw: &[u8; V4_HEADER_SIZE as usize] =
                    bytes[..V4_HEADER_SIZE as usize].try_into().unwrap();
                Ok(Self::V4(V4Header::from_bytes(raw)?))
            }
            V5_HEADER_SIZE => {
                if bytes.len() < V5_HEADER_SIZE as usize {
                    return Err(BmpError::Truncated);
                }
                let raw: &[u8; V5_HEADER_SIZE as usize] =
                    bytes[..V5_HEADER_SIZE as usize].try_into().unwrap();
                Ok(Self::V5(V5Header::from_bytes(raw)?))
            }
            size => Err(BmpError::UnsupportedHeaderSize(size)),
        }
    }

    fn to_bytes(&self) -> Vec<u8> {
        match self {
            Self::Core(header) => header.to_bytes().to_vec(),
            Self::Info(header) => header.to_bytes().to_vec(),
            Self::V4(header) => header.to_bytes().to_vec(),
            Self::V5(header) => header.to_bytes().to_vec(),
        }
    }

    pub fn header_size(&self) -> u32 {
        match self {
            Self::Core(header) => header.header_size,
            Self::Info(header) => header.header_size,
            Self::V4(header) => header.header_size,
            Self::V5(header) => header.header_size,
        }
    }

    pub fn pixel_width(&self) -> u32 {
        match self {
            Self::Core(header) => header.pixel_width(),
            Self::Info(header) => header.pixel_width(),
            Self::V4(header) => header.pixel_width(),
            Self::V5(header) => header.pixel_width(),
        }
    }

    pub fn pixel_height(&self) -> u32 {
        match self {
            Self::Core(header) => header.pixel_height(),
            Self::Info(header) => header.pixel_height(),
            Self::V4(header) => header.pixel_height(),
            Self::V5(header) => header.pixel_height(),
        }
    }

    pub fn is_bottom_up(&self) -> bool {
        match self {
            Self::Core(header) => header.is_bottom_up(),
            Self::Info(header) => header.is_bottom_up(),
            Self::V4(header) => header.is_bottom_up(),
            Self::V5(header) => header.is_bottom_up(),
        }
    }

    pub fn planes(&self) -> u16 {
        match self {
            Self::Core(header) => header.planes,
            Self::Info(header) => header.planes,
            Self::V4(header) => header.planes,
            Self::V5(header) => header.planes,
        }
    }

    pub fn bits_per_pixel(&self) -> u16 {
        match self {
            Self::Core(header) => header.bits_per_pixel,
            Self::Info(header) => header.bits_per_pixel,
            Self::V4(header) => header.bits_per_pixel,
            Self::V5(header) => header.bits_per_pixel,
        }
    }

    /// `BITMAPCOREHEADER` has no compression field and represents uncompressed bitmap data.
    pub fn compression(&self) -> u32 {
        match self {
            Self::Core(_) => BI_RGB,
            Self::Info(header) => header.compression,
            Self::V4(header) => header.compression,
            Self::V5(header) => header.compression,
        }
    }

    pub fn has_alpha(&self) -> bool {
        match self {
            Self::Core(header) => header.has_alpha(),
            Self::Info(header) => header.has_alpha(),
            Self::V4(header) => header.has_alpha(),
            Self::V5(header) => header.has_alpha(),
        }
    }

    pub fn row_stride(&self) -> usize {
        match self {
            Self::Core(header) => header.row_stride(),
            Self::Info(header) => header.row_stride(),
            Self::V4(header) => header.row_stride(),
            Self::V5(header) => header.row_stride(),
        }
    }
}

impl From<CoreHeader> for DibHeader {
    fn from(value: CoreHeader) -> Self {
        Self::Core(value)
    }
}

impl From<InfoHeader> for DibHeader {
    fn from(value: InfoHeader) -> Self {
        Self::Info(value)
    }
}

impl From<V4Header> for DibHeader {
    fn from(value: V4Header) -> Self {
        Self::V4(value)
    }
}

impl From<V5Header> for DibHeader {
    fn from(value: V5Header) -> Self {
        Self::V5(value)
    }
}

/// Parsed BMP: headers plus the raw (possibly padded, possibly bottom-up) pixel buffer.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BmpImage {
    pub file_header: FileHeader,
    /// Retains the old field name, but can now contain any supported Windows DIB header.
    pub info_header: DibHeader,
    /// Bytes between the DIB header and the pixel array (palette, masks, padding).
    pub extra: Vec<u8>,
    /// On-disk pixel bytes (BGR/BGRA, row-padded).
    pub pixel_data: Vec<u8>,
}

#[derive(Debug)]
pub enum BmpError {
    Io(std::io::Error),
    InvalidSignature([u8; 2]),
    Truncated,
    UnsupportedBitsPerPixel(u16),
    UnsupportedCompression(u32),
    UnsupportedHeaderSize(u32),
    PixelDataLength { expected: usize, actual: usize },
    NotRgb,
    ColorSpace(ColorSpaceError),
}

impl std::fmt::Display for BmpError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Io(e) => write!(f, "{e}"),
            Self::InvalidSignature(sig) => {
                write!(f, "invalid BMP signature {sig:?}, expected BM")
            }
            Self::Truncated => write!(f, "truncated BMP file"),
            Self::UnsupportedBitsPerPixel(bpp) => {
                write!(f, "unsupported bits per pixel {bpp} (need 24 or 32)")
            }
            Self::UnsupportedCompression(c) => {
                write!(f, "unsupported compression {c} (need BI_RGB=0)")
            }
            Self::UnsupportedHeaderSize(size) => write!(
                f,
                "unsupported DIB header size {size} (need 12, 40, 108, or 124)"
            ),
            Self::PixelDataLength { expected, actual } => {
                write!(f, "pixel data length {actual}, expected {expected}")
            }
            Self::NotRgb => write!(f, "working image must be RGB to pack into BMP"),
            Self::ColorSpace(e) => write!(f, "{e}"),
        }
    }
}

impl std::error::Error for BmpError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Io(e) => Some(e),
            Self::ColorSpace(e) => Some(e),
            _ => None,
        }
    }
}

impl From<std::io::Error> for BmpError {
    fn from(value: std::io::Error) -> Self {
        Self::Io(value)
    }
}

impl From<ColorSpaceError> for BmpError {
    fn from(value: ColorSpaceError) -> Self {
        Self::ColorSpace(value)
    }
}

impl BmpImage {
    pub fn width(&self) -> u32 {
        self.info_header.pixel_width()
    }

    pub fn height(&self) -> u32 {
        self.info_header.pixel_height()
    }

    pub fn bits_per_pixel(&self) -> u16 {
        self.info_header.bits_per_pixel()
    }

    pub fn has_alpha(&self) -> bool {
        self.info_header.has_alpha()
    }

    pub fn read(path: impl AsRef<Path>) -> Result<Self, BmpError> {
        todo!(
            "read {} as a 24-bit or 32-bit BI_RGB BMP",
            path.as_ref().display()
        )
    }

    pub fn write(&self, path: impl AsRef<Path>) -> Result<(), BmpError> {
        todo!("write BMP to {}", path.as_ref().display())
    }

    pub fn from_bytes(bytes: &[u8]) -> Result<Self, BmpError> {
        todo!(
            "parse {}-byte BMP buffer (headers + pixel array)",
            bytes.len()
        )
    }

    pub fn to_bytes(&self) -> Result<Vec<u8>, BmpError> {
        todo!(
            "serialize headers + extra + {} pixel bytes",
            self.pixel_data.len()
        )
    }

    /// Unpack on-disk BGR(A) into an RGB [`WorkingImage`] (top-down, no row padding).
    pub fn to_working_image(&self) -> Result<WorkingImage, BmpError> {
        todo!(
            "unpack {}x{} {}-bpp BGR(A) into RGB planes",
            self.width(),
            self.height(),
            self.bits_per_pixel()
        )
    }

    /// Pack an RGB [`WorkingImage`] into a BMP that reuses this image's headers.
    ///
    /// `image` must be [`ColorSpace::Rgb`]. Alpha is written only when this BMP is 32-bit.
    pub fn apply_working_image(&self, image: &WorkingImage) -> Result<Self, BmpError> {
        if image.color_space() != ColorSpace::Rgb {
            return Err(BmpError::NotRgb);
        }
        todo!(
            "pack RGB{} WorkingImage into {}-bpp BMP pixel_data",
            if image.has_alpha() { "A" } else { "" },
            self.bits_per_pixel()
        )
    }
}
