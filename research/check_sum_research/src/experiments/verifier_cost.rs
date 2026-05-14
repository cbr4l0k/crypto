use crate::{PartialSum, Zmod, boolean_hypercube_sum};
use std::time::Instant;

#[derive(Debug, Clone, Copy)]
pub struct VerifierCost {
    pub variables: u32,
    pub naive_us: f64,
    pub verifier_us: f64,
}

pub fn run() -> Vec<VerifierCost> {
    let field = Zmod::new(1009);
    let schedule = [
        (5, 5),
        (6, 5),
        (7, 5),
        (8, 5),
        (9, 5),
        (10, 5),
        (11, 5),
        (12, 5),
        (13, 5),
        (14, 5),
        (15, 5),
        (16, 5),
        (17, 5),
        (18, 3),
        (19, 3),
        (20, 3),
        (21, 3),
        (22, 3),
    ];
    let inner = 50_000;

    schedule
        .into_iter()
        .map(|(variables, repeats)| {
            let total_vars = variables as usize;
            let g = |point: &[u64]| point.iter().fold(0, |sum, &x| field.add(sum, x));
            let claim = boolean_hypercube_sum(&g, &field, total_vars);

            let mut messages = Vec::new();
            let mut challenges = Vec::new();
            for _ in 0..total_vars {
                let sum = PartialSum::new(&g, &field, challenges.clone(), total_vars);
                messages.push((sum.eval(0), sum.eval(1)));
                challenges.push(field.reduce(rand::random()));
            }

            let naive_us = (0..repeats)
                .map(|_| {
                    let start = Instant::now();
                    std::hint::black_box(boolean_hypercube_sum(&g, &field, total_vars));
                    start.elapsed().as_micros().max(1) as f64
                })
                .fold(f64::INFINITY, f64::min);

            let verifier_us = (0..repeats)
                .map(|_| {
                    let start = Instant::now();
                    for _ in 0..inner {
                        let mut current = claim;
                        for (i, &(s0, s1)) in messages.iter().enumerate() {
                            std::hint::black_box(field.add(s0, s1) == field.reduce(current));
                            current = field.add(s0, field.mul(challenges[i], field.sub(s1, s0)));
                        }
                        std::hint::black_box(g(&challenges) == field.reduce(current));
                    }
                    start.elapsed().as_nanos().max(1) as f64 / inner as f64 / 1000.0
                })
                .fold(f64::INFINITY, f64::min);

            VerifierCost {
                variables,
                naive_us,
                verifier_us,
            }
        })
        .collect()
}
