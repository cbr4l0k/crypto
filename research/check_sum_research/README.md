# Sum-Check experiments

The reusable protocol implementation is in `src/lib.rs`. Each experiment lives
in its own module under `src/experiments/`.

```sh
cargo run                         # small protocol example
cargo run --release --bin run_experiments
uv run plot.py
```

Experiment values are stored as full-precision CSV files in `data/`. Plotting
is independent of measurement, so figures can be regenerated without rerunning
the benchmarks. `uv` installs the compatible Matplotlib and Seaborn dependencies
from `pyproject.toml`. The script writes publication-style 300 DPI PNG files to
`../plots/`, using the filenames referenced by the report.
