//! Embed then extract must recover the seeded payload.
//!
//! Four method × color-space combinations: LSB/F5 × RGB/YCbCr.

#[test]
#[ignore = "LSB/RGB not implemented"]
fn roundtrip_lsb_rgb() {
    todo!("LSB embed/extract on an RGB WorkingImage recovers the payload");
}

#[test]
#[ignore = "LSB/YCbCr not implemented"]
fn roundtrip_lsb_ycbcr() {
    todo!("LSB embed/extract on a YCbCr WorkingImage recovers the payload");
}

#[test]
#[ignore = "F5/RGB not implemented"]
fn roundtrip_f5_rgb() {
    todo!("F5 embed/extract on an RGB WorkingImage recovers the payload");
}

#[test]
#[ignore = "F5/YCbCr not implemented"]
fn roundtrip_f5_ycbcr() {
    todo!("F5 embed/extract on a YCbCr WorkingImage recovers the payload");
}
