import type { AttributeKey, AttributeSpec } from "@me/protocol";
import type {
	ApiRouteTemplate,
	MonitorEvent,
	MonitorSnapshot,
} from "@me/protocol/monitor";
import {
	type CSSProperties,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { describe, makeLookup } from "./feed";
import { Ago, ATTR_ICON, Icon, type IconName, type Tone } from "./ui";

/* ───────── cast ───────── */

type Actor = "issuer" | "holder" | "verifier" | "bot";

const CAST: Record<Actor, { label: string; icon: IconName; tone: Tone }> = {
	issuer: { label: "Issuer", icon: "bank", tone: "ink" },
	holder: { label: "Holder", icon: "user", tone: "coral" },
	verifier: { label: "Verifier", icon: "scan", tone: "sky" },
	bot: { label: "Bot", icon: "chat", tone: "ink" },
};
const ORDER: Actor[] = ["issuer", "holder", "verifier", "bot"];
/** Horizontal centre of each actor, as a % of the stage width. */
const X: Record<Actor, number> = {
	issuer: 12.5,
	holder: 37.5,
	verifier: 62.5,
	bot: 87.5,
};

/* ───────── what each event looks like on stage ───────── */

interface Scene {
	/** Actor that works locally first (spinner ring). */
	work?: { actor: Actor; label: string };
	/** A packet travelling between two actors. */
	send?: { from: Actor; to: Actor; label: string };
	/** Where the outcome lands. */
	mark?: { actor: Actor; icon: IconName; tone: Tone };
}

function routeActor(route: ApiRouteTemplate): Actor {
	if (route.startsWith("/api/challenges")) return "verifier";
	if (route === "/api/telegram/webhook") return "bot";
	return "issuer";
}

function scene(e: MonitorEvent): Scene {
	switch (e.type) {
		case "system.started":
			return {
				work: { actor: "issuer", label: "Loading key" },
				mark: { actor: "issuer", icon: "power", tone: "ink" },
			};
		case "credential.issued":
			return {
				work: {
					actor: "issuer",
					label: `Signing ${e.data.attributeCount} slots`,
				},
				send: {
					from: "issuer",
					to: "holder",
					label: `Pass · ${e.data.signatureBytes} B seal`,
				},
				mark: { actor: "holder", icon: "card", tone: "coral" },
			};
		case "tier.granted":
			return {
				send: { from: "bot", to: "issuer", label: "/grant" },
				mark: { actor: "issuer", icon: "door", tone: "ink" },
			};
		case "challenge.created":
			return {
				work:
					e.data.origin === "bot"
						? { actor: "bot", label: "/verify" }
						: { actor: "verifier", label: "Fresh nonce" },
				send: {
					from: e.data.origin === "bot" ? "bot" : "verifier",
					to: "holder",
					label: `Challenge · ${e.data.nonceBytes} B nonce`,
				},
				mark: { actor: "holder", icon: "scan", tone: "coral" },
			};
		case "presentation.verified":
			return {
				work: { actor: "holder", label: "Building proof" },
				send: {
					from: "holder",
					to: "verifier",
					label: `Proof · ${e.data.proofBytes} B`,
				},
				mark: { actor: "verifier", icon: "check", tone: "sky" },
			};
		case "presentation.rejected":
			return {
				send: { from: "holder", to: "verifier", label: "Proof" },
				mark: { actor: "verifier", icon: "x", tone: "coral" },
			};
		case "challenge.expired":
			return {
				work: { actor: "verifier", label: "Timer ran out" },
				mark: { actor: "verifier", icon: "clock", tone: "sun" },
			};
		case "bot.command":
			return {
				send: {
					from: "holder",
					to: "bot",
					label: `/${e.data.command === "unknown" ? "?" : e.data.command}`,
				},
				mark: {
					actor: "bot",
					icon: e.data.outcome === "ok" ? "check" : "alert",
					tone: e.data.outcome === "ok" ? "ink" : "sun",
				},
			};
		case "bot.notified":
			return {
				send: { from: "bot", to: "verifier", label: "Notice" },
				mark: {
					actor: "verifier",
					icon: e.data.ok ? "send" : "x",
					tone: e.data.ok ? "sky" : "coral",
				},
			};
		case "http.rate_limited":
			return {
				mark: {
					actor: e.data.bucket === "issue" ? "issuer" : "verifier",
					icon: "bolt",
					tone: "coral",
				},
			};
		case "http.error":
			return {
				mark: { actor: routeActor(e.data.route), icon: "alert", tone: "coral" },
			};
	}
}

/* ───────── playback ───────── */

type Phase = "work" | "send" | "land";
const PHASE_MS: Record<Phase, number> = { work: 900, send: 1400, land: 1300 };
/** Beyond this backlog we skip ahead so the stage stays close to real time. */
const MAX_BACKLOG = 6;

function firstPhase(s: Scene): Phase {
	return s.work ? "work" : s.send ? "send" : "land";
}
function nextPhase(s: Scene, p: Phase): Phase | null {
	if (p === "work") return s.send ? "send" : "land";
	if (p === "send") return "land";
	return null;
}

/**
 * Plays new events one by one: the actor that works, the packet that travels,
 * where it lands. Queue `feed` with ascending events; `replay` jumps the queue.
 */
export function useStage(events: MonitorEvent[]) {
	const queue = useRef<MonitorEvent[]>([]);
	const seen = useRef(0);
	const primed = useRef(false);
	const [current, setCurrent] = useState<MonitorEvent | null>(null);
	const [phase, setPhase] = useState<Phase>("land");
	const [busy, setBusy] = useState(false);
	const [backlog, setBacklog] = useState(0);

	const start = useCallback((e: MonitorEvent) => {
		setCurrent(e);
		setPhase(firstPhase(scene(e)));
		setBusy(true);
	}, []);

	// Enqueue events newer than anything seen. The first batch only sets the scene.
	useEffect(() => {
		const newest = events[0];
		if (!primed.current) {
			primed.current = true;
			if (newest) {
				seen.current = newest.id;
				setCurrent(newest);
				setPhase("land");
			}
			return;
		}
		if (!newest) return;
		const fresh = events
			.filter((e) => e.id > seen.current)
			.sort((a, b) => a.id - b.id);
		if (!fresh.length) return;
		seen.current = Math.max(seen.current, newest.id);
		queue.current.push(...fresh);
		if (queue.current.length > MAX_BACKLOG)
			queue.current = queue.current.slice(-MAX_BACKLOG);
		setBacklog(queue.current.length);
		if (!busy) {
			const next = queue.current.shift();
			setBacklog(queue.current.length);
			if (next) start(next);
		}
	}, [events, busy, start]);

	// Advance through phases, then the queue.
	useEffect(() => {
		if (!busy || !current) return;
		const s = scene(current);
		const fast = queue.current.length > 2 ? 0.55 : 1;
		const t = setTimeout(() => {
			const p = nextPhase(s, phase);
			if (p) return setPhase(p);
			const next = queue.current.shift();
			setBacklog(queue.current.length);
			if (next) start(next);
			else setBusy(false);
		}, PHASE_MS[phase] * fast);
		return () => clearTimeout(t);
	}, [busy, current, phase, start]);

	const replay = (e: MonitorEvent) => {
		queue.current = [];
		setBacklog(0);
		setCurrent(null);
		// next tick so the same event restarts its animations
		setTimeout(() => start(e), 0);
	};

	return { current, phase, busy, backlog, replay };
}

/* ───────── view ───────── */

export function Stage({
	stage,
	snap,
}: {
	stage: ReturnType<typeof useStage>;
	snap: MonitorSnapshot;
}) {
	const { current, phase, busy, backlog } = stage;
	const s = current ? scene(current) : null;
	const d = current ? describe(current, makeLookup(snap)) : null;
	const sending = busy && phase === "send" && s?.send;
	const marked = s?.mark && (phase === "land" || !busy) ? s.mark : null;

	return (
		<section className="stage-card" aria-label="Live stage">
			<div className="stage-top">
				<h3>
					{busy
						? "Happening now"
						: current
							? "Last thing that happened"
							: "Waiting"}
				</h3>
				<span className="soft">
					{backlog > 0 ? (
						`${backlog} more queued`
					) : current && !busy ? (
						<Ago ts={current.ts} />
					) : null}
				</span>
			</div>

			<div className="stage">
				<div className="stage-track" aria-hidden />
				{ORDER.map((a) => {
					const working = busy && phase === "work" && s?.work?.actor === a;
					const mark = marked?.actor === a ? marked : null;
					const involved =
						s &&
						(s.work?.actor === a ||
							s.send?.from === a ||
							s.send?.to === a ||
							s.mark?.actor === a);
					return (
						<div
							key={a}
							className={`actor ${working ? "busy" : ""} ${involved ? "" : "dim"}`}
						>
							<span
								key={mark ? `${current?.id}-m` : a}
								className={`actor-bubble tone-${mark?.tone ?? CAST[a].tone} ${mark ? "landed" : ""}`}
							>
								<Icon name={mark?.icon ?? CAST[a].icon} size={26} />
							</span>
							<span className="actor-label">{CAST[a].label}</span>
							<span className="actor-work">
								{working ? s?.work?.label : " "}
							</span>
						</div>
					);
				})}
				{sending && s?.send ? (
					<span
						key={`${current?.id}-p`}
						className="packet"
						style={
							{
								"--from": `${X[s.send.from]}%`,
								"--to": `${X[s.send.to]}%`,
								animationDuration: `${PHASE_MS.send}ms`,
							} as CSSProperties
						}
					>
						{s.send.label}
					</span>
				) : null}
			</div>

			{d && current ? (
				<div className="stage-caption" key={current.id}>
					<b>{d.title}</b>
					<p className="stage-text">{d.text}</p>
				</div>
			) : (
				<p className="body-text stage-empty">
					Nothing has happened yet. Open the miniapp, get a pass, and answer a
					challenge: every step will play out here.
				</p>
			)}

			{current ? <Anatomy event={current} snap={snap} /> : null}
		</section>
	);
}

/* ───────── anatomy: the 7 slots and the bytes on the wire ───────── */

const SHORT: Record<AttributeKey, string> = {
	first_name: "Name",
	username: "Handle",
	is_premium: "Premium",
	language: "Language",
	tier: "Tier",
	age_over_18: "18+",
	valid_until: "Valid until",
};

type SlotState = "signed" | "shown" | "hidden" | "asked" | "optional" | "idle";

function Slots({
	attrs,
	state,
}: {
	attrs: AttributeSpec[];
	state: (a: AttributeSpec) => SlotState;
}) {
	return (
		<ol className="slots">
			{attrs.map((a, i) => {
				const st = state(a);
				return (
					<li
						key={a.key}
						className={`slot slot-${st} src-${a.source}`}
						style={{ animationDelay: `${i * 70}ms` }}
					>
						<Icon
							name={st === "hidden" ? "lock" : ATTR_ICON[a.key]}
							size={16}
						/>
						<span>{SHORT[a.key]}</span>
					</li>
				);
			})}
		</ol>
	);
}

function Bytes({
	parts,
	total,
	scale,
}: {
	parts: { bytes: number; label: string; tone: string }[];
	total: string;
	scale: number;
}) {
	return (
		<div className="bytes">
			<div className="bytes-bar">
				{parts.map((p, i) => (
					<i
						// biome-ignore lint/suspicious/noArrayIndexKey: fixed order of byte segments
						key={i}
						className={`byte-seg byte-${p.tone}`}
						style={{
							width: `${(p.bytes / scale) * 100}%`,
							animationDelay: `${i * 60}ms`,
						}}
						title={p.label}
					/>
				))}
			</div>
			<span className="bytes-total">{total}</span>
		</div>
	);
}

function Anatomy({
	event: e,
	snap,
}: {
	event: MonitorEvent;
	snap: MonitorSnapshot;
}) {
	const attrs = [...snap.issuer.attributes].sort((a, b) => a.index - b.index);
	const sz = snap.issuer.sizes;
	const fullProof = sz.proofBase + sz.proofPerHidden * attrs.length;

	if (e.type === "credential.issued") {
		return (
			<div className="anatomy" key={e.id}>
				<p className="anatomy-title">
					All {attrs.length} slots signed together, so none can be swapped or
					edited later
				</p>
				<Slots attrs={attrs} state={() => "signed"} />
				<Bytes
					parts={[{ bytes: sz.signature, label: "BBS signature", tone: "ink" }]}
					total={`${sz.signature} B signature, whatever is inside`}
					scale={fullProof}
				/>
			</div>
		);
	}

	if (e.type === "challenge.created") {
		const req = new Set(e.data.requiredKeys);
		const opt = new Set(e.data.optionalKeys);
		return (
			<div className="anatomy" key={e.id}>
				<p className="anatomy-title">What this verifier is asking to see</p>
				<Slots
					attrs={attrs}
					state={(a) =>
						req.has(a.key) ? "asked" : opt.has(a.key) ? "optional" : "idle"
					}
				/>
				<Bytes
					parts={[{ bytes: e.data.nonceBytes, label: "Nonce", tone: "sun" }]}
					total={`${e.data.nonceBytes} B random nonce, so an old proof can't be replayed`}
					scale={fullProof}
				/>
			</div>
		);
	}

	if (e.type === "presentation.verified") {
		const shown = new Set(e.data.disclosedKeys);
		const hidden = e.data.hiddenKeys.length;
		return (
			<div className="anatomy" key={e.id}>
				<p className="anatomy-title">
					What the verifier learned: {e.data.disclosedKeys.length} revealed,{" "}
					{hidden} proven but hidden
				</p>
				<Slots
					attrs={attrs}
					state={(a) => (shown.has(a.key) ? "shown" : "hidden")}
				/>
				<Bytes
					parts={[
						{ bytes: sz.proofBase, label: "Fixed proof part", tone: "sky" },
						...e.data.hiddenKeys.map(() => ({
							bytes: sz.proofPerHidden,
							label: "One hidden attribute",
							tone: "hidden",
						})),
					]}
					total={`${e.data.proofBytes} B = ${sz.proofBase} + ${sz.proofPerHidden} × ${hidden} hidden`}
					scale={fullProof}
				/>
			</div>
		);
	}

	return null;
}
