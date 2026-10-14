use std::path::PathBuf;

use clap::{Parser, ValueEnum};
use stego_lab::{ColorSpace, EmbedConfig, Method, embed_bmp};

#[derive(Clone, Copy, Debug, ValueEnum)]
enum ColorSpaceArg {
    Rgb,
    #[value(name = "ycbcr")]
    YCbCr,
}

impl From<ColorSpaceArg> for ColorSpace {
    fn from(value: ColorSpaceArg) -> Self {
        match value {
            ColorSpaceArg::Rgb => ColorSpace::Rgb,
            ColorSpaceArg::YCbCr => ColorSpace::YCbCr,
        }
    }
}

#[derive(Clone, Copy, Debug, ValueEnum)]
enum MethodArg {
    Lsb,
    F5,
}

impl From<MethodArg> for Method {
    fn from(value: MethodArg) -> Self {
        match value {
            MethodArg::Lsb => Method::Lsb,
            MethodArg::F5 => Method::F5,
        }
    }
}

/// Embed a seeded pseudorandom payload into a 24/32-bit BMP (LSB or F5).
#[derive(Parser, Debug)]
#[command(name = "stego-lab", version, about)]
struct Args {
    /// Cover BMP (24-bit RGB or 32-bit RGBA)
    #[arg(short, long)]
    input: PathBuf,

    /// Destination stego BMP
    #[arg(short, long)]
    output: PathBuf,

    /// Working color space for embedding
    #[arg(long, value_enum)]
    color_space: ColorSpaceArg,

    /// Embedding method
    #[arg(long, value_enum)]
    method: MethodArg,

    /// Payload length in bits
    #[arg(long)]
    payload_bits: usize,

    /// Seed for the pseudorandom payload (and default F5 permutation)
    #[arg(long)]
    seed: u64,

    /// LSBs used per sample
    #[arg(long, default_value_t = 1)]
    bits_per_channel: u8,

    /// F5 Hamming k (n = 2^k - 1). Ignored for LSB.
    #[arg(long, default_value_t = 2)]
    f5_k: u8,

    /// F5 permutation seed. Defaults to --seed.
    #[arg(long)]
    permutation_seed: Option<u64>,
}

impl Args {
    fn to_config(&self) -> EmbedConfig {
        EmbedConfig {
            color_space: self.color_space.into(),
            method: self.method.into(),
            payload_bits: self.payload_bits,
            seed: self.seed,
            bits_per_channel: self.bits_per_channel,
            f5_k: self.f5_k,
            permutation_seed: self.permutation_seed,
        }
    }
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args = Args::parse();
    let report = embed_bmp(&args.input, &args.output, &args.to_config())?;
    println!("{report}");
    Ok(())
}
