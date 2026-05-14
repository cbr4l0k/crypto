use check_sum_research::experiments;
use std::{fs, io::Write, path::Path};

fn write_file(path: &Path, header: &str, rows: impl Iterator<Item = String>) {
    let mut file = fs::File::create(path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    writeln!(file, "{header}").unwrap();
    for row in rows {
        writeln!(file, "{row}").unwrap();
    }
    println!("saved {}", path.display());
}

fn main() {
    let data_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("data");
    fs::create_dir_all(&data_dir).expect("cannot create data directory");

    let cost = experiments::verifier_cost();
    write_file(
        &data_dir.join("verifier_cost.csv"),
        "variables,naive_us,verifier_us",
        cost.iter()
            .map(|r| format!("{},{:.17},{:.17}", r.variables, r.naive_us, r.verifier_us)),
    );

    let soundness = experiments::soundness();
    write_file(
        &data_dir.join("soundness_error.csv"),
        "field_size,theoretical_escape,empirical_escape",
        soundness.iter().map(|r| {
            format!(
                "{},{:.17},{:.17}",
                r.field_size, r.theoretical_escape, r.empirical_escape
            )
        }),
    );

    let degree = experiments::degree_effect();
    write_file(
        &data_dir.join("degree_effect.csv"),
        "degree,prover_us,soundness_error",
        degree
            .iter()
            .map(|r| format!("{},{:.17},{:.17}", r.degree, r.prover_us, r.soundness_error)),
    );
}
