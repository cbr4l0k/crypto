import { useCallback, useRef, useState } from "react";
import { haptic } from "./telegram";
import { Icon, type IconName, type Tone } from "./ui";

/**
 * A small centered "what's happening right now" scene: two parties, a packet
 * travelling between them, and a plain-language caption for each step.
 */

export type Side = "left" | "right";

export interface Actor {
	label: string;
	icon: IconName;
	tone: Tone;
}

export interface FlowStep {
	title: string;
	detail: string;
	/** Who acts. With `to`, a packet travels from → to; without it, `from` works locally. */
	from: Side;
	to?: Side;
	/** Short label riding on the travelling packet. */
	payload?: string;
}

interface FlowState {
	actors: [Actor, Actor];
	step: FlowStep;
	index: number;
	total: number;
	status: "run" | "done" | "fail";
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function useFlow(actors: [Actor, Actor], total: number) {
	const [state, setState] = useState<FlowState | null>(null);
	const index = useRef(0);
	const actorsRef = useRef(actors);
	actorsRef.current = actors;

	/** Shows a step and resolves after `holdMs`, so it can be read. Run real work alongside. */
	const step = useCallback(
		(s: FlowStep, holdMs = 1600) => {
			const i = index.current++;
			setState({
				actors: actorsRef.current,
				step: s,
				index: i,
				total,
				status: "run",
			});
			haptic.tap("light");
			return sleep(holdMs);
		},
		[total],
	);

	const done = useCallback(
		async (s: FlowStep, holdMs = 1500) => {
			setState({
				actors: actorsRef.current,
				step: s,
				index: total - 1,
				total,
				status: "done",
			});
			haptic.success();
			await sleep(holdMs);
			setState(null);
			index.current = 0;
		},
		[total],
	);

	const fail = useCallback(
		(message: string) => {
			haptic.error();
			setState((prev) => ({
				actors: actorsRef.current,
				step: {
					title: "That didn't work",
					detail: message,
					from: prev?.step.to ?? prev?.step.from ?? "left",
				},
				index: prev?.index ?? 0,
				total,
				status: "fail",
			}));
		},
		[total],
	);

	const close = useCallback(() => {
		setState(null);
		index.current = 0;
	}, []);

	return { state, step, done, fail, close };
}

/** Lets a sync, CPU-heavy step start only after the scene has painted. */
export const nextPaint = () => sleep(80);

function ActorNode({
	actor,
	busy,
	mark,
}: {
	actor: Actor;
	busy: boolean;
	mark: "check" | "x" | null;
}) {
	return (
		<div className={`flow-actor ${busy ? "busy" : ""}`}>
			<span className={`flow-bubble tone-${actor.tone}`}>
				<Icon name={mark ?? actor.icon} size={26} />
			</span>
			<span className="flow-label">{actor.label}</span>
		</div>
	);
}

export function FlowModal({ flow }: { flow: ReturnType<typeof useFlow> }) {
	const s = flow.state;
	if (!s) return null;
	const { step, status } = s;
	const travelling =
		status === "run" && step.to !== undefined && step.to !== step.from;
	const working = (side: Side) =>
		status === "run" && !travelling && step.from === side;
	const mark = (side: Side) =>
		status === "done" && step.from === side
			? "check"
			: status === "fail" && step.from === side
				? "x"
				: null;

	return (
		<div className="flow-backdrop">
			<div
				className={`flow-card flow-${status}`}
				role="status"
				aria-live="polite"
			>
				<div className="flow-stage">
					<ActorNode
						actor={s.actors[0]}
						busy={working("left")}
						mark={mark("left")}
					/>
					<div className="flow-track">
						{travelling ? (
							<span
								key={s.index}
								className={`flow-packet ${step.from === "left" ? "ltr" : "rtl"}`}
							>
								{step.payload ?? ""}
							</span>
						) : null}
					</div>
					<ActorNode
						actor={s.actors[1]}
						busy={working("right")}
						mark={mark("right")}
					/>
				</div>
				<div className="flow-caption" key={`${s.index}-${status}`}>
					<b>{step.title}</b>
					<p>{step.detail}</p>
				</div>
				<div className="flow-progress" aria-hidden>
					{Array.from({ length: s.total }, (_, i) => (
						<i
							// biome-ignore lint/suspicious/noArrayIndexKey: fixed-length progress dots
							key={i}
							className={
								i < s.index || status === "done"
									? "past"
									: i === s.index
										? "now"
										: ""
							}
						/>
					))}
				</div>
				{status === "fail" ? (
					<button
						type="button"
						className="btn-primary ink small"
						onClick={flow.close}
					>
						Close
					</button>
				) : null}
			</div>
		</div>
	);
}
