use crate::{PartialSum, Verifier, Zmod, boolean_hypercube_sum};

#[derive(Debug, Clone, Copy)]
pub struct Soundness {
    pub field_size: u64,
    pub theoretical_escape: f64,
    pub empirical_escape: f64,
}

pub fn run() -> Vec<Soundness> {
    const TOTAL_VARS: usize = 3;
    const TRIALS: usize = 1000;

    [17, 31, 97, 257, 1009, 65537]
        .into_iter()
        .map(|p| {
            let field = Zmod::new(p);
            let g = |point: &[u64]| {
                let (x1, x2, x3) = (point[0], point[1], point[2]);
                let linear = field.add(field.add(x1, x2), x3);
                let quadratic = field.add(
                    field.add(field.mul(x1, x2), field.mul(x1, x3)),
                    field.mul(x2, x3),
                );
                field.add(linear, quadratic)
            };
            let claim = boolean_hypercube_sum(&g, &field, TOTAL_VARS);
            let mut escaped = 0;

            for _ in 0..TRIALS {
                let mut verifier = Verifier::new(field.clone(), claim);
                for _ in 0..TOTAL_VARS - 1 {
                    let sum =
                        PartialSum::new(&g, &field, verifier.challenges().to_vec(), TOTAL_VARS);
                    assert!(verifier.check_round(&sum, None).accepted);
                }

                let honest =
                    PartialSum::new(&g, &field, verifier.challenges().to_vec(), TOTAL_VARS);
                let challenge = verifier.sample_challenge();
                let tamper = field.mul(challenge, field.sub(challenge, 1));
                verifier
                    .accept_prover_evaluation(challenge, field.add(honest.eval(challenge), tamper));
                escaped += usize::from(verifier.finalize(&g).accepted);
            }

            Soundness {
                field_size: p,
                theoretical_escape: 6.0 / p as f64,
                empirical_escape: escaped as f64 / TRIALS as f64,
            }
        })
        .collect()
}
