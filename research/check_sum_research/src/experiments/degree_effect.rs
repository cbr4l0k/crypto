use crate::{PartialSum, Verifier, Zmod, boolean_hypercube_sum};
use std::time::Instant;

#[derive(Debug, Clone, Copy)]
pub struct DegreeEffect {
    pub degree: u32,
    pub prover_us: f64,
    pub soundness_error: f64,
}

pub fn run() -> Vec<DegreeEffect> {
    const TOTAL_VARS: usize = 6;
    const P: u64 = 1009;
    const REPEATS: usize = 200;
    let field = Zmod::new(P);

    [1, 2, 3, 4, 5, 6, 8, 10]
        .into_iter()
        .map(|degree| {
            let g = |point: &[u64]| {
                point.iter().fold(0, |sum, &x| {
                    let power = (0..degree).fold(1, |value, _| field.mul(value, x));
                    field.add(sum, power)
                })
            };
            let claim = boolean_hypercube_sum(&g, &field, TOTAL_VARS);
            let total_us: u128 = (0..REPEATS)
                .map(|_| {
                    let start = Instant::now();
                    let mut verifier = Verifier::new(field.clone(), claim);
                    for _ in 0..TOTAL_VARS {
                        let sum =
                            PartialSum::new(&g, &field, verifier.challenges().to_vec(), TOTAL_VARS);
                        assert!(verifier.check_round(&sum, None).accepted);
                    }
                    std::hint::black_box(verifier.finalize(&g));
                    start.elapsed().as_micros()
                })
                .sum();

            DegreeEffect {
                degree,
                prover_us: total_us as f64 / REPEATS as f64,
                soundness_error: degree as f64 * TOTAL_VARS as f64 / P as f64,
            }
        })
        .collect()
}
