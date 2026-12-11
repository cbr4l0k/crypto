import type { AttributeSource, ErrorCode } from "@me/protocol";
import type {
	MonitorRange,
	MonitorSnapshot,
	SeriesBucket,
} from "@me/protocol/monitor";
import { type ReactNode, useMemo, useState } from "react";
import { ERROR_TEXT, Feed } from "./feed";
import { type LinkStatus, type MonitorState, useMonitor, useNow } from "./live";
import { Stage, useStage } from "./stage";
import {
	ATTR_ICON,
	Countdown,
	clock,
	fmtDuration,
	fmtInt,
	fmtMs,
	fromBase64Url,
	Icon,
	POLICY_LOOK,
	Seal,
	SectionHead,
	SOURCE_META,
	Tile,
	toHex,
} from "./ui";

export type Scheme = "light" | "dark";

export function App({
	scheme,
	onToggleScheme,
}: {
	scheme: Scheme;
	onToggleScheme: () => void;
}) {
	const [range, setRange] = useState<MonitorRange>("1h");
	const state = useMonitor(range);
	const snap = state.snapshot;

	return (
		<div className="app">
			<header className="topbar">
				<h1 className="heading">
					<span>Issuer</span>
					<b>Monitor</b>
				</h1>
				<div className="topbar-side">
					<Status state={state} />
					<div className="texttabs" role="tablist" aria-label="Time range">
						{(["1h", "24h"] as const).map((r) => (
							<button
								key={r}
								type="button"
								role="tab"
								aria-selected={range === r}
								className={range === r ? "on" : ""}
								onClick={() => setRange(r)}
							>
								{r === "1h" ? "Last hour" : "Last 24h"}
							</button>
						))}
					</div>
					<button
						type="button"
						className="icon-btn"
						onClick={onToggleScheme}
						aria-label={`Switch to ${scheme === "dark" ? "light" : "dark"} theme`}
					>
						<Icon name={scheme === "dark" ? "sun" : "moon"} size={20} />
					</button>
				</div>
			</header>

			<p className="lede">
				A BBS+ issuer signs a pass once, then holders prove single facts from it
				to verifiers. Everything below is what this server saw happen, live.
			</p>

			{snap ? (
				<Dashboard state={state} snap={snap} />
			) : (
				<div className="loading">
					{state.error ? (
						<p className="body-text">
							Can't reach the monitor yet ({state.error}). Retrying.
						</p>
					) : (
						<span className="spinner big" role="status" aria-label="Loading" />
					)}
				</div>
			)}
		</div>
	);
}

/* ───────── status ───────── */

const STATUS_TEXT: Record<LinkStatus, string> = {
	connecting: "Connecting",
	live: "Live",
	reconnecting: "Reconnecting",
};

function Status({ state }: { state: MonitorState }) {
	const now = useNow();
	const snap = state.snapshot;
	const uptime = snap
		? snap.live.uptimeSec + Math.max(0, (now - snap.generatedAt) / 1000)
		: null;
	return (
		<div className={`status status-${state.status}`} role="status">
			<i aria-hidden />
			<b>{STATUS_TEXT[state.status]}</b>
			{snap ? (
				<span className="status-meta">
					<span>
						<Icon name="users" size={15} />
						{state.viewers} watching
					</span>
					{uptime !== null ? <span>Up {fmtDuration(uptime)}</span> : null}
				</span>
			) : null}
		</div>
	);
}

/* ───────── dashboard ───────── */

function Dashboard({
	state,
	snap,
}: {
	state: MonitorState;
	snap: MonitorSnapshot;
}) {
	const t = snap.totals;
	const stage = useStage(state.events);
	return (
		<main className="dash">
			<Stage stage={stage} snap={snap} />

			<section className="panel">
				<div className="panel-head">
					<h3>
						{snap.range === "1h" ? "The last hour" : "The last 24 hours"} at a
						glance
					</h3>
					<p className="panel-note">
						Totals since the server started; the chart covers the selected
						range.
					</p>
				</div>
				<div className="tiles">
					<Tile
						tone="ink"
						label="Passes issued"
						value={fmtInt(t.credentialsIssued)}
						icon="card"
					/>
					<Tile
						tone="coral"
						label="Distinct holders"
						value={fmtInt(t.holders)}
						icon="users"
					/>
					<Tile
						tone="sky"
						label="Verified proofs"
						value={fmtInt(t.verified)}
						sub={`of ${fmtInt(t.challengesCreated)} challenges`}
						icon="shield"
					/>
					<Tile
						tone="sun"
						label="Pending challenges"
						value={fmtInt(state.pending)}
						sub={`${fmtInt(t.expired)} expired`}
						icon="clock"
					/>
					<Tile
						tone="ink"
						label="Signing, median"
						value={fmtMs(snap.perf.signMs.p50)}
						sub={`p95 ${fmtMs(snap.perf.signMs.p95)}`}
						icon="pen"
					/>
					<Tile
						tone="sky"
						label="Verifying, median"
						value={fmtMs(snap.perf.verifyMs.p50)}
						sub={`p95 ${fmtMs(snap.perf.verifyMs.p95)}`}
						icon="bolt"
					/>
				</div>
				<TrafficChart snap={snap} />
			</section>

			<div className="grid-2">
				<section className="block">
					<SectionHead
						title="What's happening"
						sub="Each line is one thing the issuer, a verifier or the bot just did."
					/>
					<Feed
						events={state.events}
						snapshot={snap}
						playingId={stage.busy ? (stage.current?.id ?? null) : null}
						onReplay={(e) => {
							stage.replay(e);
							window.scrollTo({ top: 0, behavior: "smooth" });
						}}
					/>
				</section>
				<section className="block">
					<SectionHead
						title="Selective disclosure"
						sub="Verifiers ask for a few facts. Everything else stays hidden but is still proven to be signed."
					/>
					<Policies snap={snap} />
					<Attributes snap={snap} />
					<Rejections rejections={snap.rejections} />
				</section>
			</div>

			<div className="grid-2">
				<section className="block">
					<SectionHead
						title="Recent challenges"
						sub="Shown by a one-way reference, never the real challenge ID."
					/>
					<Challenges snap={snap} />
				</section>
				<section className="block">
					<SectionHead title="Issuer identity" />
					<IssuerCard snap={snap} />
				</section>
			</div>
		</main>
	);
}

/* ───────── traffic chart ───────── */

type Metric = "issued" | "challenges" | "verified" | "rejected" | "requests";

const METRICS: { id: Metric; label: string; tone: string }[] = [
	{ id: "issued", label: "Issued", tone: "white" },
	{ id: "challenges", label: "Challenges", tone: "sun" },
	{ id: "verified", label: "Verified", tone: "sky" },
	{ id: "rejected", label: "Rejected", tone: "coral" },
	{ id: "requests", label: "Requests", tone: "white" },
];

function sumBuckets(buckets: SeriesBucket[]): Omit<SeriesBucket, "t"> {
	const s = {
		issued: 0,
		challenges: 0,
		verified: 0,
		rejected: 0,
		expired: 0,
		requests: 0,
		errors: 0,
	};
	for (const b of buckets) {
		s.issued += b.issued;
		s.challenges += b.challenges;
		s.verified += b.verified;
		s.rejected += b.rejected;
		s.expired += b.expired;
		s.requests += b.requests;
		s.errors += b.errors;
	}
	return s;
}

function TrafficChart({ snap }: { snap: MonitorSnapshot }) {
	const [metric, setMetric] = useState<Metric>("verified");
	const [hover, setHover] = useState<number | null>(null);
	const { buckets, bucketMs } = snap.series;
	const peak = Math.max(0, ...buckets.map((b) => b[metric]));
	const max = Math.max(1, peak);
	const tone = METRICS.find((m) => m.id === metric)?.tone ?? "white";
	const focus = hover !== null ? buckets[hover] : undefined;
	const sums = focus ?? sumBuckets(buckets);
	const first = buckets[0];
	const last = buckets[buckets.length - 1];

	return (
		<div className="chart">
			<div className="chart-head">
				<div className="pill-row left" role="tablist" aria-label="Chart metric">
					{METRICS.map((m) => (
						<button
							key={m.id}
							type="button"
							role="tab"
							aria-selected={metric === m.id}
							className={`pill dark ${metric === m.id ? "on" : ""}`}
							onClick={() => setMetric(m.id)}
						>
							<i className={`dot dot-${m.tone}`} />
							{m.label}
						</button>
					))}
				</div>
				<p className="chart-detail">
					<b>
						{focus
							? `${clock(focus.t)} to ${clock(focus.t + bucketMs)}`
							: "Whole range"}
					</b>
					<span>
						{sums.issued} issued · {sums.challenges} challenges ·{" "}
						{sums.verified} verified · {sums.rejected} rejected · {sums.expired}{" "}
						expired · {sums.requests} requests
						{sums.errors ? ` · ${sums.errors} errors` : ""}
					</span>
				</p>
			</div>
			<div
				className={`bars tone-${tone}`}
				onPointerLeave={() => setHover(null)}
			>
				{buckets.map((b, i) => {
					const v = b[metric];
					const err = metric === "requests" ? b.errors : 0;
					return (
						<button
							key={b.t}
							type="button"
							className={`bar ${hover === i ? "on" : ""}`}
							onPointerEnter={() => setHover(i)}
							onFocus={() => setHover(i)}
							onClick={() => setHover(i)}
							aria-label={`${clock(b.t)}: ${v} ${metric}`}
						>
							<span
								className="bar-fill"
								style={{ height: `${(v / max) * 100}%` }}
							>
								{err ? (
									<span
										className="bar-err"
										style={{ height: `${(err / Math.max(1, v)) * 100}%` }}
									/>
								) : null}
							</span>
						</button>
					);
				})}
			</div>
			<div className="chart-axis">
				<span>{first ? clock(first.t) : ""}</span>
				<span>
					Peak {peak} per {fmtDuration(bucketMs / 1000)}
				</span>
				<span>{last ? clock(last.t + bucketMs) : ""}</span>
			</div>
		</div>
	);
}

/* ───────── policies & attributes ───────── */

function Policies({ snap }: { snap: MonitorSnapshot }) {
	const stats = new Map(snap.policies.map((p) => [p.policyId, p]));
	const max = Math.max(1, ...snap.policies.map((p) => p.created));
	return (
		<ul className="rows">
			{snap.issuer.policies.map((p) => {
				const s = stats.get(p.id) ?? {
					created: 0,
					verified: 0,
					rejected: 0,
					expired: 0,
				};
				const open = Math.max(0, s.created - s.verified - s.expired);
				const look = POLICY_LOOK[p.id];
				const hidden =
					snap.issuer.attributes.length - p.required.length - p.optional.length;
				const pct = (n: number) => `${(n / max) * 100}%`;
				return (
					<li key={p.id} className="row policy-row">
						<span className={`bubble tone-${look.tone}`}>
							<Icon name={look.icon} size={18} />
						</span>
						<span className="row-text">
							<b>{p.title}</b>
							<small>
								Asks for {p.required.length}
								{p.optional.length ? ` (+${p.optional.length} optional)` : ""},{" "}
								{hidden > 0 ? `${hidden} always hidden` : "hides nothing"}
							</small>
							<span className="stack" aria-hidden>
								<i className="seg seg-sky" style={{ width: pct(s.verified) }} />
								<i className="seg seg-sun" style={{ width: pct(s.expired) }} />
								<i className="seg seg-open" style={{ width: pct(open) }} />
							</span>
						</span>
						<span className="row-right policy-nums">
							<b>{s.verified}</b>
							<small>
								of {s.created}
								{s.rejected ? (
									<>
										{" "}
										· <em>{s.rejected} turned down</em>
									</>
								) : null}
							</small>
						</span>
					</li>
				);
			})}
			<li className="legend">
				<span>
					<i className="dot dot-sky" />
					Verified
				</span>
				<span>
					<i className="dot dot-sun" />
					Expired
				</span>
				<span>
					<i className="dot dot-open" />
					Still open
				</span>
			</li>
		</ul>
	);
}

const SOURCE_ORDER: AttributeSource[] = ["telegram", "issuer", "self"];

function Attributes({ snap }: { snap: MonitorSnapshot }) {
	const stats = new Map(snap.disclosure.map((d) => [d.key, d]));
	return (
		<div className="attr-groups">
			{SOURCE_ORDER.map((src) => {
				const attrs = snap.issuer.attributes.filter((a) => a.source === src);
				if (!attrs.length) return null;
				return (
					<div key={src}>
						<h4 className={`group-title src-dot-${src}`}>
							{SOURCE_META[src].label}
						</h4>
						<ul className="rows">
							{attrs.map((a) => {
								const d = stats.get(a.key) ?? { disclosed: 0, hidden: 0 };
								const total = d.disclosed + d.hidden;
								return (
									<li key={a.key} className="attr-row">
										<span className={`mini-bubble src-${a.source}`}>
											<Icon name={ATTR_ICON[a.key]} size={14} />
										</span>
										<span className="attr-label">{a.label}</span>
										<span className="meter" aria-hidden>
											<i
												className={`meter-fill src-${a.source}`}
												style={{
													width: total ? `${(d.disclosed / total) * 100}%` : 0,
												}}
											/>
										</span>
										<span className="attr-nums">
											<b>{d.disclosed}</b> shown · {d.hidden} hidden
										</span>
									</li>
								);
							})}
						</ul>
					</div>
				);
			})}
			<p className="body-text small">
				The coloured part is how often a verified proof revealed that attribute;
				the grey part is how often it stayed hidden. Hidden attributes cost 32 B
				each in the proof and nothing in privacy.
			</p>
		</div>
	);
}

function Rejections({
	rejections,
}: {
	rejections: Partial<Record<ErrorCode, number>>;
}) {
	const rows = (Object.entries(rejections) as [ErrorCode, number][])
		.filter(([, n]) => n > 0)
		.sort((a, b) => b[1] - a[1]);
	if (!rows.length) return null;
	return (
		<div className="rejections">
			<h4 className="group-title src-dot-coral">Why proofs were turned down</h4>
			<ul className="rows">
				{rows.map(([code, n]) => (
					<li key={code} className="rej-row">
						<span>{ERROR_TEXT[code]}</span>
						<b>{n}</b>
					</li>
				))}
			</ul>
		</div>
	);
}

/* ───────── challenges ───────── */

function Challenges({ snap }: { snap: MonitorSnapshot }) {
	if (!snap.challenges.length) {
		return (
			<p className="empty">
				No challenges yet. Open the verifier in the miniapp or send /verify to
				the bot.
			</p>
		);
	}
	return (
		<ul className="rows">
			{snap.challenges.map((c) => {
				const p = snap.issuer.policies.find((x) => x.id === c.policyId);
				const look = POLICY_LOOK[c.policyId];
				return (
					<li key={c.ref} className="row">
						<span className={`bubble tone-${look.tone}`}>
							<Icon name={look.icon} size={18} />
						</span>
						<span className="row-text">
							<b>
								<code className="ref">{c.ref}</code>
							</b>
							<small>
								{p?.title ?? c.policyId} · opened {clock(c.createdAt)} ·{" "}
								{c.attempts} attempt{c.attempts === 1 ? "" : "s"}
							</small>
						</span>
						<span className="row-right">
							{c.status === "pending" ? (
								<Countdown until={c.expiresAt} />
							) : c.status === "verified" ? (
								<span className="tag tag-sky">
									<Icon name="check" size={14} />
									Verified
								</span>
							) : (
								<span className="tag tag-sun">
									<Icon name="clock" size={14} />
									Expired
								</span>
							)}
						</span>
					</li>
				);
			})}
		</ul>
	);
}

/* ───────── issuer card ───────── */

function IssuerCard({ snap }: { snap: MonitorSnapshot }) {
	const i = snap.issuer;
	const bytes = useMemo(() => fromBase64Url(i.publicKey), [i.publicKey]);
	const hex = useMemo(() => toHex(bytes), [bytes]);
	const [copied, setCopied] = useState(false);
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(hex);
			setCopied(true);
			setTimeout(() => setCopied(false), 1500);
		} catch {
			setCopied(false);
		}
	};
	const facts: [string, ReactNode][] = [
		["Key ID", <code key="k">{i.keyId}</code>],
		["Fingerprint", <code key="f">{i.publicKeyFingerprint}</code>],
		["Schema", <code key="s">{i.schemaId}</code>],
		["Signature", `${i.sizes.signature} B per pass`],
		[
			"Proof",
			`${i.sizes.proofBase} B + ${i.sizes.proofPerHidden} B per hidden attribute`,
		],
		["Challenge lifetime", fmtDuration(i.challengeTtlSeconds)],
		["Pass lifetime", `${i.credentialTtlDays} days`],
		[
			"Bot",
			i.botMode === "disabled"
				? "Off"
				: `${i.botUsername ? `@${i.botUsername}` : "Running"}, ${i.botMode}`,
		],
	];
	return (
		<article className="card issuer">
			<header className="issuer-head">
				<span className="bubble big tone-ink">
					<Icon name="bank" size={22} />
				</span>
				<div>
					<b>BLS12-381 public key</b>
					<small>
						{bytes.length || i.sizes.publicKey} bytes · anyone can check a proof
						with it
					</small>
				</div>
			</header>
			<Seal bytes={bytes} />
			<div className="key-box">
				<code className="hex">{hex}</code>
				<button type="button" className="pill" onClick={copy}>
					<Icon name={copied ? "check" : "copy"} size={15} />
					{copied ? "Copied" : "Copy key"}
				</button>
			</div>
			<dl className="facts">
				{facts.map(([k, v]) => (
					<div key={k} className="fact">
						<dt>{k}</dt>
						<dd>{v}</dd>
					</div>
				))}
				<div className="fact">
					<dt>Ciphersuite</dt>
					<dd>
						<code className="wrap">{i.ciphersuite}</code>
					</dd>
				</div>
			</dl>
			<div className="note">
				<Icon name="lock" size={18} />
				<div>
					<p>
						Offline phone-to-phone QR checks never reach this server, so they
						aren't shown here.
					</p>
					<p>
						This monitor records event counts, attribute names and proof sizes.
						It never stores holder values, Telegram IDs, signatures or proof
						bytes.
					</p>
				</div>
			</div>
		</article>
	);
}
