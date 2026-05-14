#!/usr/bin/env python3
"""Plot saved Sum-Check experiment data without rerunning experiments."""

from pathlib import Path
import csv

import matplotlib.pyplot as plt
import seaborn as sns

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
PLOTS = ROOT.parent / "plots"
PLOTS.mkdir(exist_ok=True)

COLORS = {"blue": "#276FBF", "red": "#D1495B", "ink": "#243447"}

sns.set_theme(
    context="paper",
    style="whitegrid",
    font="DejaVu Sans",
    font_scale=1.15,
    rc={
        "axes.edgecolor": "#CBD2D9",
        "axes.labelcolor": COLORS["ink"],
        "axes.titlecolor": COLORS["ink"],
        "axes.titleweight": "bold",
        "figure.facecolor": "white",
        "grid.color": "#E5E9ED",
        "grid.linewidth": 0.7,
        "legend.frameon": False,
        "text.color": COLORS["ink"],
        "xtick.color": "#52606D",
        "ytick.color": "#52606D",
    },
)


def read(name):
    with (DATA / f"{name}.csv").open(newline="") as source:
        return list(csv.DictReader(source))


def save(figure, name):
    figure.savefig(
        PLOTS / f"{name}.png",
        dpi=300,
        bbox_inches="tight",
        facecolor="white",
    )
    plt.close(figure)


def finish_axis(axis):
    sns.despine(ax=axis)
    axis.grid(axis="x", visible=False)
    axis.margins(x=0.02)


def verifier_cost():
    rows = read("verifier_cost")
    variables = [int(row["variables"]) for row in rows]
    naive = [float(row["naive_us"]) for row in rows]
    verifier = [float(row["verifier_us"]) for row in rows]
    figure, axis = plt.subplots(figsize=(8.4, 4.8), layout="constrained")
    sns.lineplot(
        x=variables, y=naive, marker="o", linewidth=2.2, markersize=6,
        color=COLORS["red"], label=r"Naive sum ($2^v$ evaluations)", ax=axis,
    )
    sns.lineplot(
        x=variables, y=verifier, marker="o", linewidth=2.2, markersize=6,
        color=COLORS["blue"], label="Sum-Check verifier", ax=axis,
    )
    axis.set(
        yscale="log",
        xlabel=r"Number of variables, $v$",
        ylabel="Wall-clock time (μs, log scale)",
        title="Verifier cost vs. naive evaluation",
    )
    axis.text(
        0, 1.01, r"$\mathbb{F}_{1009}$  •  individual degree $d=1$",
        transform=axis.transAxes, color="#68737D", va="bottom",
    )
    axis.legend(loc="upper left")
    finish_axis(axis)
    save(figure, "verifier_cost")


def soundness_error():
    rows = read("soundness_error")
    fields = [int(row["field_size"]) for row in rows]
    empirical_catch = [1 - float(row["empirical_escape"]) for row in rows]
    theoretical_catch = [1 - float(row["theoretical_escape"]) for row in rows]
    figure, axis = plt.subplots(figsize=(8.4, 4.8), layout="constrained")
    sns.lineplot(
        x=fields, y=theoretical_catch, linewidth=2.2, color=COLORS["red"],
        label=r"Theoretical lower bound $1-dv/|\mathbb{F}|$", ax=axis,
    )
    sns.lineplot(
        x=fields, y=empirical_catch, marker="o", linewidth=2.2, markersize=7,
        color=COLORS["blue"], label="Empirical catch rate", ax=axis,
    )
    axis.set(
        xscale="log",
        ylim=(0.6, 1.01),
        xlabel=r"Field size, $|\mathbb{F}|$ (log scale)",
        ylabel="Probability of catching a dishonest prover",
        title="Soundness in practice",
    )
    axis.text(
        0, 1.01, r"1,000 trials per field  •  $d=2$  •  $v=3$",
        transform=axis.transAxes, color="#68737D", va="bottom",
    )
    axis.legend(loc="lower right")
    finish_axis(axis)
    save(figure, "soundness_error")


def degree_effect():
    rows = read("degree_effect")
    degree = [int(row["degree"]) for row in rows]
    figure, axes = plt.subplots(
        2, 1, figsize=(8.4, 7.2), sharex=True, layout="constrained",
    )
    sns.lineplot(
        x=degree, y=[float(row["prover_us"]) for row in rows],
        marker="o", linewidth=2.2, markersize=7, color=COLORS["blue"], ax=axes[0],
    )
    sns.lineplot(
        x=degree, y=[float(row["soundness_error"]) for row in rows],
        marker="o", linewidth=2.2, markersize=7, color=COLORS["red"], ax=axes[1],
    )
    axes[0].set(title="Prover cost", ylabel="Time per run (μs)", xlabel="")
    axes[1].set(
        title="Soundness bound",
        xlabel=r"Individual degree, $d$",
        ylabel=r"Error bound, $dv/|\mathbb{F}|$",
    )
    figure.suptitle(
        r"Effect of polynomial degree  •  $v=6$  •  $\mathbb{F}_{1009}$",
        fontsize=14, fontweight="bold",
    )
    for axis in axes:
        finish_axis(axis)
    save(figure, "degree_effect")


if __name__ == "__main__":
    verifier_cost()
    soundness_error()
    degree_effect()
    print(f"saved plots to {PLOTS}")
