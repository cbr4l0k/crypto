import type {
	AttributeKey,
	AttributeSpec,
	ErrorCode,
	Policy,
	PolicyId,
} from "@me/protocol";
import type {
	BotCommandName,
	MonitorEvent,
	MonitorSnapshot,
	RejectStage,
} from "@me/protocol/monitor";
import { type ReactNode, useState } from "react";
import { Ago, fmtMs, Icon, type IconName, type Tone } from "./ui";

/* ───────── categories ───────── */

export type Category = "all" | "issuance" | "proofs" | "bot" | "errors";

const FILTERS: { id: Category; label: string }[] = [
	{ id: "all", label: "All" },
	{ id: "issuance", label: "Issuance" },
	{ id: "proofs", label: "Proofs" },
	{ id: "bot", label: "Bot" },
	{ id: "errors", label: "Errors" },
];

function inCategory(e: MonitorEvent, c: Category): boolean {
	switch (c) {
		case "all":
			return true;
		case "issuance":
			return (
				e.type === "credential.issued" ||
				e.type === "tier.granted" ||
				e.type === "system.started"
			);
		case "proofs":
			return (
				e.type === "challenge.created" ||
				e.type === "presentation.verified" ||
				e.type === "presentation.rejected" ||
				e.type === "challenge.expired"
			);
		case "bot":
			return e.type === "bot.command" || e.type === "bot.notified";
		case "errors":
			return (
				e.type === "presentation.rejected" ||
				e.type === "http.error" ||
				e.type === "http.rate_limited" ||
				(e.type === "bot.notified" && !e.data.ok)
			);
	}
}

/* ───────── plain-language copy ───────── */

export const ERROR_TEXT: Record<ErrorCode, string> = {
	UNAUTHORIZED: "Telegram sign-in didn't check out",
	INIT_DATA_EXPIRED: "Telegram sign-in was too old",
	BAD_REQUEST: "Malformed request",
	NOT_FOUND: "Unknown challenge",
	CHALLENGE_EXPIRED: "Challenge had expired",
	CHALLENGE_CONSUMED: "Challenge was already used",
	POLICY_NOT_SATISFIED: "Pass didn't meet the policy",
	CREDENTIAL_EXPIRED: "Pass had expired",
	INVALID_PROOF: "Proof didn't verify",
	RATE_LIMITED: "Too many requests",
	INTERNAL_ERROR: "Server error",
};

const STAGE_TEXT: Record<RejectStage, string> = {
	precheck: "before any maths ran",
	parse: "while reading the proof",
	verify: "during the pairing check",
	consume: "while closing the challenge",
};

const COMMAND_TEXT: Record<BotCommandName, string> = {
	start: "/start",
	pass: "/pass",
	verify: "/verify",
	issuer: "/issuer",
	help: "/help",
	grant: "/grant",
	unknown: "an unknown command",
};

export interface Described {
	tone: Tone;
	icon: IconName;
	title: string;
	text: ReactNode;
	extra?: ReactNode;
}

export interface Lookup {
	policy: (id: PolicyId | null) => Policy | undefined;
	attr: (key: AttributeKey) => AttributeSpec | undefined;
	snapshot: MonitorSnapshot;
}

function Ref({ value }: { value: string | null }) {
	return value ? (
		<code className="ref">{value}</code>
	) : (
		<>an unknown challenge</>
	);
}

function KeyChips({
	lookup,
	shown,
	hidden,
}: {
	lookup: Lookup;
	shown: AttributeKey[];
	hidden: AttributeKey[];
}) {
	return (
		<div className="chips">
			{shown.map((k) => (
				<span
					key={k}
					className={`chip src-${lookup.attr(k)?.source ?? "issuer"}`}
				>
					<i />
					{lookup.attr(k)?.label ?? k}
				</span>
			))}
			{hidden.length ? (
				<span className="chip chip-hidden">
					<Icon name="eyeOff" size={13} />
					{hidden.length} hidden
				</span>
			) : null}
		</div>
	);
}

export function describe(e: MonitorEvent, lookup: Lookup): Described {
	const { snapshot } = lookup;
	const sizes = snapshot.issuer.sizes;
	switch (e.type) {
		case "system.started":
			return {
				tone: "ink",
				icon: "power",
				title: "Issuer came online",
				text: (
					<>
						Loaded signing key <code>{e.data.keyId}</code>. The bot is{" "}
						{e.data.botMode === "disabled"
							? "off"
							: `running by ${e.data.botMode}`}
						.
					</>
				),
			};
		case "credential.issued":
			return {
				tone: "ink",
				icon: "card",
				title: "Issued a pass",
				text: (
					<>
						Signed {e.data.attributeCount} attribute slots into one{" "}
						{e.data.signatureBytes} B seal in {fmtMs(e.data.signMs)}, valid for{" "}
						{e.data.validForDays} days. The pass went straight to the holder;
						the issuer keeps no copy.
					</>
				),
			};
		case "tier.granted":
			return {
				tone: "ink",
				icon: "door",
				title: "Access tier changed",
				text: "An organizer changed someone's tier. It takes effect the next time they renew their pass.",
			};
		case "challenge.created": {
			const p = lookup.policy(e.data.policyId);
			return {
				tone: "coral",
				icon: "scan",
				title: `New challenge · ${p?.title ?? e.data.policyId}`,
				text: (
					<>
						A verifier {e.data.origin === "bot" ? "in the bot" : "in the app"}{" "}
						opened <Ref value={e.data.ref} /> with a fresh {e.data.nonceBytes} B
						nonce. It asks for {e.data.requiredKeys.length} attribute
						{e.data.requiredKeys.length === 1 ? "" : "s"}
						{e.data.optionalKeys.length
							? ` (+${e.data.optionalKeys.length} optional)`
							: ""}{" "}
						and expires in {Math.round(e.data.ttlSeconds / 60)} min.
					</>
				),
			};
		}
		case "presentation.verified": {
			const p = lookup.policy(e.data.policyId);
			const u = e.data.hiddenKeys.length;
			return {
				tone: "sky",
				icon: "shield",
				title: `Proof verified · ${p?.title ?? e.data.policyId}`,
				text: (
					<>
						Showed {e.data.disclosedKeys.length} of{" "}
						{e.data.disclosedKeys.length + u} attributes and proved the other{" "}
						{u} were signed without revealing them. Proof was{" "}
						<b>
							{e.data.proofBytes} B ({sizes.proofBase} + {sizes.proofPerHidden}·
							{u})
						</b>
						, checked in {fmtMs(e.data.verifyMs)}. Answered{" "}
						<Ref value={e.data.ref} />; no name, ID or signature reached the
						server, so this proof can't be linked to any other.
					</>
				),
				extra: (
					<KeyChips
						lookup={lookup}
						shown={e.data.disclosedKeys}
						hidden={e.data.hiddenKeys}
					/>
				),
			};
		}
		case "presentation.rejected": {
			const p = lookup.policy(e.data.policyId);
			return {
				tone: "coral",
				icon: "x",
				title: `Proof turned down${p ? ` · ${p.title}` : ""}`,
				text: (
					<>
						{ERROR_TEXT[e.data.code]}, caught {STAGE_TEXT[e.data.stage]}
						{e.data.verifyMs !== null ? ` (${fmtMs(e.data.verifyMs)})` : ""}.
						Attempt {e.data.attempts} on <Ref value={e.data.ref} />.
					</>
				),
			};
		}
		case "challenge.expired": {
			const p = lookup.policy(e.data.policyId);
			return {
				tone: "sun",
				icon: "clock",
				title: `Challenge expired · ${p?.title ?? e.data.policyId}`,
				text: (
					<>
						<Ref value={e.data.ref} /> ran out of time after {e.data.attempts}{" "}
						attempt{e.data.attempts === 1 ? "" : "s"}. Its nonce can never be
						used again.
					</>
				),
			};
		}
		case "bot.command":
			return {
				tone: e.data.outcome === "ok" ? "ink" : "sun",
				icon: "chat",
				title: `Bot answered ${COMMAND_TEXT[e.data.command]}`,
				text: `${e.data.viaCallback ? "Tapped from a button" : "Typed in chat"}${e.data.hasPayload ? " with a payload" : ""}. Outcome: ${e.data.outcome.replace("_", " ")}.`,
			};
		case "bot.notified":
			return {
				tone: e.data.ok ? "ink" : "coral",
				icon: "send",
				title: e.data.ok
					? "Bot sent a notification"
					: "Bot notification failed",
				text: e.data.ok
					? "Told a verifier their challenge was answered."
					: "Telegram didn't accept the message.",
			};
		case "http.rate_limited":
			return {
				tone: "coral",
				icon: "bolt",
				title: "Slowed someone down",
				text: `Too many requests hit the ${e.data.bucket} limit, so a few were refused.`,
			};
		case "http.error":
			return {
				tone: "coral",
				icon: "alert",
				title: `${e.data.status} on ${e.data.method} ${e.data.route}`,
				text: `${ERROR_TEXT[e.data.code]}, answered in ${fmtMs(e.data.durationMs)}.`,
			};
	}
}

/* ───────── feed ───────── */

export function makeLookup(snapshot: MonitorSnapshot): Lookup {
	return {
		snapshot,
		policy: (id) => snapshot.issuer.policies.find((p) => p.id === id),
		attr: (key) => snapshot.issuer.attributes.find((a) => a.key === key),
	};
}

export function Feed({
	events,
	snapshot,
	playingId,
	onReplay,
}: {
	events: MonitorEvent[];
	snapshot: MonitorSnapshot;
	playingId: number | null;
	onReplay: (e: MonitorEvent) => void;
}) {
	const [filter, setFilter] = useState<Category>("all");
	const lookup = makeLookup(snapshot);
	const shown = events.filter((e) => inCategory(e, filter));

	return (
		<div className="feed">
			<div className="pill-row" role="tablist" aria-label="Filter activity">
				{FILTERS.map((f) => (
					<button
						key={f.id}
						type="button"
						role="tab"
						aria-selected={filter === f.id}
						className={`pill ${filter === f.id ? "on" : ""}`}
						onClick={() => setFilter(f.id)}
					>
						{f.label}
					</button>
				))}
			</div>
			{shown.length === 0 ? (
				<p className="empty">
					Nothing here yet. Issue a pass or answer a challenge in the miniapp
					and it shows up within a second.
				</p>
			) : (
				<ol className="rows feed-rows" aria-live="polite">
					{shown.map((e) => {
						const d = describe(e, lookup);
						return (
							<li
								key={e.id}
								className={`row feed-row ${playingId === e.id ? "playing" : ""}`}
							>
								<span className={`bubble tone-${d.tone}`}>
									<Icon name={d.icon} size={18} />
								</span>
								<span className="row-text">
									<b>{d.title}</b>
									<span className="row-sub">{d.text}</span>
									{d.extra}
								</span>
								<span className="row-right soft feed-side">
									<Ago ts={e.ts} />
									<button
										type="button"
										className="replay"
										onClick={() => onReplay(e)}
										aria-label={`Replay "${d.title}" on the stage`}
										title="Replay on the stage"
									>
										<Icon name="play" size={14} />
									</button>
								</span>
							</li>
						);
					})}
				</ol>
			)}
		</div>
	);
}
