use plotters::prelude::*;
use std::time::Instant;

// ===== Field Arithmetic =====

#[derive(Clone)]
struct Zmod {
    p: u64,
}

impl Zmod {
    fn new(p: u64) -> Self {
        Zmod { p }
    }
    fn reduce(&self, x: u64) -> u64 {
        x.rem_euclid(self.p)
    }
    fn add(&self, a: u64, b: u64) -> u64 {
        (a as u128 + b as u128).rem_euclid(self.p as u128) as u64
    }
    fn mul(&self, a: u64, b: u64) -> u64 {
        (a as u128 * b as u128).rem_euclid(self.p as u128) as u64
    }
}

// ===== Protocol Types =====

struct Verifier {
    field: Zmod,
    current_claim: u64,
    challenges: Vec<u64>,
}

impl Verifier {
    fn new(field: Zmod, h: u64) -> Self {
        Verifier {
            field,
            current_claim: h,
            challenges: Vec::new(),
        }
    }

    fn check_round<G>(&mut self, s: &PartialSum<'_, G>, challenge: Option<u64>) -> bool
    where
        G: Fn(&[u64]) -> u64,
    {
        let computed = self.field.add(s.eval(0), s.eval(1));
        let claimed = self.field.reduce(self.current_claim);
        let accepted = computed == claimed;
        let r = challenge.unwrap_or_else(|| self.sample_challenge());
        self.current_claim = s.eval(r);
        self.challenges.push(r);
        accepted
    }

    fn finalize<G>(&self, g: &G) -> bool
    where
        G: Fn(&[u64]) -> u64,
    {
        let oracle = self.field.reduce(g(&self.challenges));
        oracle == self.field.reduce(self.current_claim)
    }

    fn sample_challenge(&self) -> u64 {
        self.field.reduce(rand::random::<u64>())
    }
}

struct PartialSum<'a, G>
where
    G: Fn(&[u64]) -> u64,
{
    g: &'a G,
    field: &'a Zmod,
    fixed: Vec<u64>,
    total_vars: usize,
}

impl<'a, G> PartialSum<'a, G>
where
    G: Fn(&[u64]) -> u64,
{
    fn new(g: &'a G, field: &'a Zmod, fixed: Vec<u64>, total_vars: usize) -> Self {
        Self {
            g,
            field,
            fixed,
            total_vars,
        }
    }

    fn eval(&self, x: u64) -> u64 {
        let remaining = self.total_vars - self.fixed.len() - 1;
        let base_len = self.fixed.len() + 1;

        let mut point = self.fixed.clone();
        point.push(x);
        point.resize(base_len + remaining, 0);

        let mut total = 0u64;
        for mask in 0..(1usize << remaining) {
            for j in 0..remaining {
                point[base_len + j] = ((mask >> j) & 1) as u64;
            }
            total = self.field.add(total, (self.g)(&point));
        }
        total
    }
}

// ===== Experiment 1: Verifier Cost vs. Naive Evaluation =====

fn exp_verifier_cost() -> Vec<(u32, f64, f64)> {
    let p = 1009u64;
    let field = Zmod::new(p);
    // For large v use fewer outer repeats to keep total runtime reasonable
    let schedule: &[(u32, usize)] = &[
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
    let inner = 50_000usize; // inner repeats for verifier (it is very fast)
    let mut results = Vec::new();

    for &(v, repeats) in schedule {
        let total_vars = v as usize;

        // g = X1 + X2 + ... + Xv  (individual degree 1)
        let g = move |point: &[u64]| -> u64 {
            let f = Zmod::new(p);
            point.iter().fold(0u64, |acc, &xi| f.add(acc, xi))
        };

        // Compute H (done once; not included in either timed region)
        let mut h = 0u64;
        for mask in 0..(1usize << total_vars) {
            let point: Vec<u64> = (0..total_vars).map(|i| ((mask >> i) & 1) as u64).collect();
            h = field.add(h, g(&point));
        }

        // Pre-compute prover messages OFFLINE (not in verifier timer).
        // For a degree-1 polynomial each s_i is determined by s_i(0) and s_i(1).
        // We also pre-sample the verifier's challenges so the verifier timer
        // only covers the cheap arithmetic, not randomness generation.
        let mut prover_msgs: Vec<(u64, u64)> = Vec::new(); // (s_i(0), s_i(1))
        let mut challenges: Vec<u64> = Vec::new();
        {
            for _ in 0..total_vars {
                let fixed = challenges.clone();
                let s = PartialSum::new(&g, &field, fixed, total_vars);
                let s0 = s.eval(0);
                let s1 = s.eval(1);
                prover_msgs.push((s0, s1));
                challenges.push(field.reduce(rand::random::<u64>()));
            }
        }

        // --- Naive: verifier enumerates all 2^v points herself ---
        let naive_us = {
            let mut best = u128::MAX;
            for _ in 0..repeats {
                let t = Instant::now();
                let mut sum = 0u64;
                for mask in 0..(1usize << total_vars) {
                    let point: Vec<u64> =
                        (0..total_vars).map(|i| ((mask >> i) & 1) as u64).collect();
                    sum = field.add(sum, g(&point));
                }
                std::hint::black_box(sum);
                let e = t.elapsed().as_micros();
                if e < best {
                    best = e;
                }
            }
            best.max(1) as f64
        };

        // --- Sum-Check verifier: cheap arithmetic on received messages + one oracle ---
        // Per round: check s_i(0)+s_i(1)==claim (1 add + 1 cmp), then
        // compute s_i(r) via degree-1 Lagrange interpolation (1 sub + 1 mul + 1 add).
        // Final: evaluate g at the v chosen points (v additions).
        let verifier_ns = {
            let mut best = u128::MAX;
            for _ in 0..repeats {
                let t = Instant::now();
                for _ in 0..inner {
                    let mut claim = h;
                    let mut ok = true;
                    for (i, &(s0, s1)) in prover_msgs.iter().enumerate() {
                        if field.add(s0, s1) != field.reduce(claim) {
                            ok = false;
                            break;
                        }
                        let r = challenges[i];
                        let diff = field.add(s1, field.p - s0);
                        claim = field.add(s0, field.mul(r, diff));
                    }
                    if ok {
                        let oracle = field.reduce(g(&challenges));
                        std::hint::black_box(oracle == field.reduce(claim));
                    }
                }
                let e = t.elapsed().as_nanos() / inner as u128;
                if e < best {
                    best = e;
                }
            }
            best.max(1) as f64 // nanoseconds
        };
        let verifier_us = verifier_ns / 1000.0; // convert to μs

        println!(
            "v={:2}: naive={:8.0} μs   verifier={:7.3} μs   speedup={:.0}x",
            v,
            naive_us,
            verifier_us,
            naive_us / verifier_us
        );
        results.push((v, naive_us, verifier_us));
    }
    results
}

// ===== Experiment 2: Soundness Error in Practice =====
// Fix v=3, d=2; vary |F|. Dishonest prover tampers in the final round.
// Escape probability per trial ≈ 2/|F|; theoretical bound = dv/|F| = 6/|F|.

fn exp_soundness() -> Vec<(u64, f64, f64)> {
    let total_vars = 3usize;
    let trials = 1000usize;
    let field_sizes: &[u64] = &[17, 31, 97, 257, 1009, 65537];
    // d=2 (degree of g), v=3
    let d = 2u64;
    let v = total_vars as u64;
    let mut results = Vec::new();

    for &p in field_sizes {
        let field = Zmod::new(p);

        // g = X1 + X2 + X3 + X1*X2 + X1*X3 + X2*X3  (individual degree 2)
        let g = move |point: &[u64]| -> u64 {
            let f = Zmod::new(p);
            let (x1, x2, x3) = (point[0], point[1], point[2]);
            let linear = f.add(f.add(x1, x2), x3);
            let quad = f.add(f.add(f.mul(x1, x2), f.mul(x1, x3)), f.mul(x2, x3));
            f.add(linear, quad)
        };

        // Compute true H
        let mut h = 0u64;
        for mask in 0..(1usize << total_vars) {
            let point: Vec<u64> = (0..total_vars).map(|i| ((mask >> i) & 1) as u64).collect();
            h = field.add(h, g(&point));
        }

        // Dishonest prover: honest for rounds 1..v-1, then in the last round
        // sends  ŝ_v(X) = honest_s_v(X) + X*(X-1)
        // X*(X-1) = 0 at X in {0,1}, so the sum check passes, but at a
        // random point r_v it introduces the error X*(X-1) ≠ 0 with
        // probability 1 - 2/|F|, which the final oracle check catches.
        let mut escaped = 0usize;
        for _ in 0..trials {
            let mut all_ok = true;
            let mut verifier = Verifier::new(field.clone(), h);

            // Honest rounds 1 .. v-1
            for _ in 0..(total_vars - 1) {
                let fixed = verifier.challenges.clone();
                let s = PartialSum::new(&g, &field, fixed, total_vars);
                if !verifier.check_round(&s, None) {
                    all_ok = false;
                    break;
                }
            }
            if !all_ok {
                continue;
            }

            // Tampered last round
            let fixed = verifier.challenges.clone();
            let honest_s = PartialSum::new(&g, &field, fixed, total_vars);

            // Dishonest s_v(x) = honest_s_v(x) + 1 * x*(x-1)
            let tampered_eval = |x: u64| -> u64 {
                let honest_val = honest_s.eval(x);
                // x*(x-1) mod p: compute (x-1) as x + p - 1 to avoid underflow
                let xm1 = field.reduce(x + field.p - 1);
                let tamper = field.mul(x, xm1);
                field.add(honest_val, tamper)
            };

            // Verifier sum-check: tampered_eval(0)+tampered_eval(1) = honest_s(0)+honest_s(1)
            // since 0*(0-1)+1*(1-1) = 0+0 = 0, so the sum constraint is unchanged
            let r = verifier.sample_challenge();
            verifier.current_claim = tampered_eval(r);
            verifier.challenges.push(r);

            // Final oracle check: does the dishonest polynomial agree with g at the random point?
            // Escape iff x*(x-1) = 0 at r, i.e., r in {0,1}
            if verifier.finalize(&g) {
                escaped += 1;
            }
        }

        let empirical_escape = escaped as f64 / trials as f64;
        let theoretical_escape = (d * v) as f64 / p as f64;
        println!(
            "|F|={:6}: bound={:.4}  empirical_escape={:.4}  catch={:.4}",
            p,
            theoretical_escape,
            empirical_escape,
            1.0 - empirical_escape
        );
        results.push((p, theoretical_escape, empirical_escape));
    }
    results
}

// ===== Experiment 3: Effect of Polynomial Degree =====
// Fix v=6, |F|=F_1009; vary d. Shows how d affects both prover cost
// and the soundness bound dv/|F|.

fn exp_degree() -> Vec<(u32, f64, f64)> {
    let total_vars = 6usize;
    let p = 1009u64;
    let field = Zmod::new(p);
    let degrees: &[u32] = &[1, 2, 3, 4, 5, 6, 8, 10];
    let repeats = 200usize;
    let mut results = Vec::new();

    for &d in degrees {
        // g_d(X1,...,Xv) = X1^d + X2^d + ... + Xv^d
        let g = move |point: &[u64]| -> u64 {
            let f = Zmod::new(p);
            point.iter().fold(0u64, |acc, &xi| {
                let mut power = 1u64;
                for _ in 0..d {
                    power = f.mul(power, xi);
                }
                f.add(acc, power)
            })
        };

        // Compute H once
        let mut h = 0u64;
        for mask in 0..(1usize << total_vars) {
            let point: Vec<u64> = (0..total_vars).map(|i| ((mask >> i) & 1) as u64).collect();
            h = field.add(h, g(&point));
        }

        // Time the full prover computation across all v rounds
        let mut total_us = 0u128;
        for _ in 0..repeats {
            let t = Instant::now();
            let mut verifier = Verifier::new(field.clone(), h);
            for _ in 0..total_vars {
                let fixed = verifier.challenges.clone();
                let s = PartialSum::new(&g, &field, fixed, total_vars);
                verifier.check_round(&s, None);
            }
            std::hint::black_box(verifier.finalize(&g));
            total_us += t.elapsed().as_micros();
        }
        let prover_us = total_us as f64 / repeats as f64;
        let soundness_error = (d as f64 * total_vars as f64) / p as f64;

        println!(
            "d={:2}: prover={:7.1} μs   soundness_error={:.4}",
            d, prover_us, soundness_error
        );
        results.push((d, prover_us, soundness_error));
    }
    results
}

// ===== Plotting =====

fn plot_verifier_cost(
    data: &[(u32, f64, f64)],
    output_dir: &std::path::Path,
) -> Result<(), Box<dyn std::error::Error>> {
    let path = output_dir.join("verifier_cost.png");
    let root = BitMapBackend::new(&path, (800, 480)).into_drawing_area();
    root.fill(&WHITE)?;

    let max_y = data.iter().map(|&(_, n, _)| n).fold(1.0f64, f64::max) * 5.0;
    let min_y = data.iter().map(|&(_, _, v)| v).fold(f64::MAX, f64::min) * 0.3;
    let x0 = data.first().unwrap().0 as i32;
    let x1 = data.last().unwrap().0 as i32;

    let mut chart = ChartBuilder::on(&root)
        .caption(
            "Verifier Cost vs. Naive Evaluation  (F₁₀₀₉, d = 1)",
            ("sans-serif", 20),
        )
        .margin(20)
        .x_label_area_size(45)
        .y_label_area_size(90)
        .build_cartesian_2d(x0..x1 + 1, (min_y.max(1e-4)..max_y).log_scale())?;

    chart
        .configure_mesh()
        .x_desc("Number of variables  v")
        .y_desc("Verifier wall-clock time  (μs, log scale)")
        .x_labels(data.len())
        .y_label_formatter(&|y| {
            if *y >= 1_000_000.0 {
                format!("{:.0}M", y / 1_000_000.0)
            } else if *y >= 1_000.0 {
                format!("{:.0}k", y / 1_000.0)
            } else if *y >= 1.0 {
                format!("{:.0}", y)
            } else {
                format!("{:.3}", y)
            }
        })
        .draw()?;

    // Naive line
    chart
        .draw_series(LineSeries::new(
            data.iter().map(|&(v, naive, _)| (v as i32, naive)),
            RGBColor(200, 50, 50).stroke_width(2),
        ))?
        .label("Naive sum  (2^v evaluations)")
        .legend(|(x, y)| PathElement::new(vec![(x, y), (x + 20, y)], RGBColor(200, 50, 50)));

    chart.draw_series(
        data.iter().map(|&(v, naive, _)| {
            Circle::new((v as i32, naive), 5, RGBColor(200, 50, 50).filled())
        }),
    )?;

    // Verifier line
    chart
        .draw_series(LineSeries::new(
            data.iter().map(|&(v, _, ver)| (v as i32, ver)),
            RGBColor(50, 100, 200).stroke_width(2),
        ))?
        .label("Sum-Check verifier")
        .legend(|(x, y)| PathElement::new(vec![(x, y), (x + 20, y)], RGBColor(50, 100, 200)));

    chart
        .draw_series(data.iter().map(|&(v, _, ver)| {
            Circle::new((v as i32, ver), 5, RGBColor(50, 100, 200).filled())
        }))?;

    chart
        .configure_series_labels()
        .background_style(WHITE.mix(0.85))
        .border_style(BLACK)
        .position(SeriesLabelPosition::UpperLeft)
        .draw()?;

    root.present()?;
    println!("Saved {}", path.display());
    Ok(())
}

fn plot_soundness(
    data: &[(u64, f64, f64)],
    output_dir: &std::path::Path,
) -> Result<(), Box<dyn std::error::Error>> {
    let path = output_dir.join("soundness_error.png");
    let root = BitMapBackend::new(&path, (800, 480)).into_drawing_area();
    root.fill(&WHITE)?;

    let min_p = data.first().unwrap().0 as f64;
    let max_p = data.last().unwrap().0 as f64;

    let mut chart = ChartBuilder::on(&root)
        .caption(
            "Soundness Error in Practice  (d = 2, v = 3, 1000 trials each)",
            ("sans-serif", 20),
        )
        .margin(20)
        .x_label_area_size(50)
        .y_label_area_size(70)
        .build_cartesian_2d((min_p..max_p * 3.0).log_scale(), 0.0f64..1.05f64)?;

    chart
        .configure_mesh()
        .x_desc("Field size  |F|  (log scale)")
        .y_desc("Catch rate  (1 − escape probability)")
        .x_label_formatter(&|x| {
            if *x >= 1_000.0 {
                format!("{:.0}k", x / 1_000.0)
            } else {
                format!("{:.0}", x)
            }
        })
        .y_label_formatter(&|y| format!("{:.2}", y))
        .draw()?;

    // Theoretical curve — draw as a smooth line over many x values
    let theory: Vec<(f64, f64)> = {
        let mut pts = Vec::new();
        let mut p = min_p;
        while p <= max_p * 2.0 {
            let dv = 6.0_f64; // d=2, v=3
            pts.push((p, (1.0 - dv / p).clamp(0.0, 1.0)));
            p *= 1.04;
        }
        pts
    };

    chart
        .draw_series(LineSeries::new(
            theory,
            RGBColor(200, 50, 50).stroke_width(2),
        ))?
        .label("Theoretical bound  1 − dv/|F|")
        .legend(|(x, y)| PathElement::new(vec![(x, y), (x + 20, y)], RGBColor(200, 50, 50)));

    // Empirical catch rate
    let empirical: Vec<(f64, f64)> = data
        .iter()
        .map(|&(p, _, emp)| (p as f64, 1.0 - emp))
        .collect();

    chart
        .draw_series(LineSeries::new(
            empirical.iter().cloned(),
            RGBColor(50, 100, 200).stroke_width(2),
        ))?
        .label("Empirical catch rate")
        .legend(|(x, y)| PathElement::new(vec![(x, y), (x + 20, y)], RGBColor(50, 100, 200)));

    chart.draw_series(
        empirical
            .iter()
            .map(|&(p, c)| Circle::new((p, c), 6, RGBColor(50, 100, 200).filled())),
    )?;

    chart
        .configure_series_labels()
        .background_style(WHITE.mix(0.85))
        .border_style(BLACK)
        .position(SeriesLabelPosition::LowerRight)
        .draw()?;

    root.present()?;
    println!("Saved {}", path.display());
    Ok(())
}

fn plot_degree_effect(
    data: &[(u32, f64, f64)],
    output_dir: &std::path::Path,
) -> Result<(), Box<dyn std::error::Error>> {
    let path = output_dir.join("degree_effect.png");
    let root = BitMapBackend::new(&path, (800, 720)).into_drawing_area();
    root.fill(&WHITE)?;

    // Title banner
    root.draw_text(
        "Effect of Polynomial Degree  (v = 6,  F₁₀₀₉)",
        &TextStyle::from(("sans-serif", 20).into_font()).color(&BLACK),
        (80, 10),
    )?;

    let (upper, lower) = root.split_vertically(360);

    let max_d = data.iter().map(|&(d, _, _)| d).max().unwrap() as i32;

    // --- Upper panel: prover time ---
    {
        let max_t = data.iter().map(|&(_, t, _)| t).fold(0.0f64, f64::max) * 1.25;
        let mut chart = ChartBuilder::on(&upper)
            .margin_top(35)
            .margin_left(10)
            .margin_right(20)
            .margin_bottom(5)
            .x_label_area_size(40)
            .y_label_area_size(70)
            .build_cartesian_2d(0i32..max_d + 1, 0.0f64..max_t)?;

        chart
            .configure_mesh()
            .x_desc("Individual degree  d")
            .y_desc("Prover time per run  (μs)")
            .x_labels(data.len())
            .y_label_formatter(&|y| format!("{:.0}", y))
            .draw()?;

        chart
            .draw_series(LineSeries::new(
                data.iter().map(|&(d, t, _)| (d as i32, t)),
                RGBColor(50, 100, 200).stroke_width(2),
            ))?
            .label("Prover time")
            .legend(|(x, y)| PathElement::new(vec![(x, y), (x + 20, y)], RGBColor(50, 100, 200)));

        chart
            .draw_series(data.iter().map(|&(d, t, _)| {
                Circle::new((d as i32, t), 5, RGBColor(50, 100, 200).filled())
            }))?;

        chart
            .configure_series_labels()
            .background_style(WHITE.mix(0.85))
            .border_style(BLACK)
            .draw()?;
    }

    // --- Lower panel: soundness error ---
    {
        let max_e = data.iter().map(|&(_, _, e)| e).fold(0.0f64, f64::max) * 1.25;
        let mut chart = ChartBuilder::on(&lower)
            .margin_top(15)
            .margin_left(10)
            .margin_right(20)
            .margin_bottom(20)
            .x_label_area_size(45)
            .y_label_area_size(70)
            .build_cartesian_2d(0i32..max_d + 1, 0.0f64..max_e)?;

        chart
            .configure_mesh()
            .x_desc("Individual degree  d")
            .y_desc("Soundness error  dv/|F|")
            .x_labels(data.len())
            .y_label_formatter(&|y| format!("{:.4}", y))
            .draw()?;

        chart
            .draw_series(LineSeries::new(
                data.iter().map(|&(d, _, e)| (d as i32, e)),
                RGBColor(200, 50, 50).stroke_width(2),
            ))?
            .label("dv/|F| = 6d/1009")
            .legend(|(x, y)| PathElement::new(vec![(x, y), (x + 20, y)], RGBColor(200, 50, 50)));

        chart.draw_series(
            data.iter()
                .map(|&(d, _, e)| Circle::new((d as i32, e), 5, RGBColor(200, 50, 50).filled())),
        )?;

        chart
            .configure_series_labels()
            .background_style(WHITE.mix(0.85))
            .border_style(BLACK)
            .draw()?;
    }

    root.present()?;
    println!("Saved {}", path.display());
    Ok(())
}

// ===== Entry point =====

fn main() {
    let output_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .join("plots");
    std::fs::create_dir_all(&output_dir).expect("cannot create plots directory");

    println!("=== Experiment 1: Verifier Cost vs. Naive Evaluation ===");
    let cost_data = exp_verifier_cost();
    plot_verifier_cost(&cost_data, &output_dir).expect("plot 1 failed");

    println!("\n=== Experiment 2: Soundness Error in Practice ===");
    let soundness_data = exp_soundness();
    plot_soundness(&soundness_data, &output_dir).expect("plot 2 failed");

    println!("\n=== Experiment 3: Effect of Polynomial Degree ===");
    let degree_data = exp_degree();
    plot_degree_effect(&degree_data, &output_dir).expect("plot 3 failed");

    println!("\nAll plots saved to {}", output_dir.display());
}
