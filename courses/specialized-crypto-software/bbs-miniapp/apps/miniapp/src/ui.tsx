import {
	type AttributeKey,
	type AttributeSource,
	type AttributeSpec,
	type Credential,
	fromBase64Url,
	type PolicyId,
} from "@me/protocol";
import qrcode from "qrcode-generator";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { CredentialState } from "./session";
import { haptic, inTelegram, tg } from "./telegram";

/* ───────── formatting ───────── */

export function formatValue(
	key: AttributeKey,
	value: string | undefined,
): string {
	if (value === undefined) return "";
	if (key === "is_premium" || key === "age_over_18")
		return value === "true" ? "Yes" : "No";
	if (key === "username") return value ? `@${value}` : "None";
	if (key === "language") return value ? value.toUpperCase() : "None";
	if (key === "tier") return value.charAt(0).toUpperCase() + value.slice(1);
	return value || "None";
}

export const proofSize = (undisclosed: number) => 272 + 32 * undisclosed;

export type Tone = "coral" | "sun" | "sky" | "ink";

export const POLICY_LOOK: Record<PolicyId, { icon: IconName; tone: Tone }> = {
	premium: { icon: "star", tone: "sky" },
	adult: { icon: "calendar", tone: "sun" },
	"speaker-door": { icon: "door", tone: "coral" },
	"full-profile": { icon: "id", tone: "ink" },
};

/* ───────── icons ───────── */

const ICONS = {
	card: "M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5zM3 10h18M7 15h3",
	scan: "M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16",
	shield: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4",
	chart: "M5 20V11M10 20V4M15 20v-8M20 20v-5",
	back: "M15 5l-7 7 7 7",
	lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
	eyeOff:
		"M3 3l18 18M10.6 6.1A9.7 9.7 0 0 1 12 6c5 0 9 6 9 6a16 16 0 0 1-2.7 3.3M6.4 7.6C4.3 9.1 3 12 3 12s4 6 9 6c1.3 0 2.5-.3 3.5-.8M9.9 10a3 3 0 0 0 4.1 4.1",
	check: "M5 12.5l4.5 4.5L19 7",
	x: "M6 6l12 12M18 6L6 18",
	share: "M12 15V3M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5",
	copy: "M9 9h11v11H9zM15 9V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h4",
	send: "M21 3L10 14M21 3l-6.5 18-4.5-7-7-4.5z",
	bank: "M4 20h16M6 20v-9M18 20v-9M10 20v-5h4v5M3 10l9-6 9 6",
	pen: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
	plus: "M12 5v14M5 12h14",
	star: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
	door: "M6 21V4h12v17M3.5 21h17M14.5 12.5v.01",
	id: "M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5zM14 10h4M14 14h3M9 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 16c.6-1.3 1.7-2 3-2s2.4.7 3 2",
	calendar: "M4 6h16v15H4zM4 10.5h16M8.5 3.5V8M15.5 3.5V8",
	globe:
		"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.5 9h17M3.5 15h17M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z",
	at: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1",
	user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5",
	refresh: "M20 12a8 8 0 1 1-2.3-5.7M20 4.5V9h-4.5",
	trash: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13",
	link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
	key: "M14.5 9.5a5 5 0 1 0-1.4 3.5L20 20M17 17l2-2",
	bolt: "M13 3L5 13.5h6L10 21l8-10.5h-6z",
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
	return (
		<svg
			className="icon"
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={1.8}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden
		>
			<path d={ICONS[name]} />
		</svg>
	);
}

/* ───────── telegram bindings ───────── */

/** Drives Telegram's native MainButton; renders an in-page button in a normal browser. */
export function PrimaryAction(props: {
	text: string;
	onClick: () => void;
	disabled?: boolean;
	busy?: boolean;
	tone?: "ink" | "go";
}) {
	const { text, disabled = false, busy = false, tone = "ink" } = props;
	const handler = useRef(props.onClick);
	handler.current = props.onClick;

	useEffect(() => {
		if (!inTelegram || !tg) return;
		const mb = tg.MainButton;
		const h = () => handler.current();
		mb.onClick(h);
		return () => {
			mb.offClick(h);
			mb.hideProgress();
			mb.setParams({ is_visible: false });
		};
	}, []);

	useEffect(() => {
		if (!inTelegram || !tg) return;
		const mb = tg.MainButton;
		mb.setParams({
			text,
			is_visible: true,
			is_active: !disabled && !busy,
			...(tone === "go" ? { color: "#ff5a5f", text_color: "#ffffff" } : {}),
		});
		if (busy) mb.showProgress(false);
		else mb.hideProgress();
	}, [text, disabled, busy, tone]);

	if (inTelegram) return null;
	return (
		<div className="dock">
			<button
				type="button"
				className={`btn-primary ${tone}`}
				disabled={disabled || busy}
				onClick={() => {
					haptic.tap("medium");
					handler.current();
				}}
			>
				{busy ? <span className="spinner" aria-hidden /> : null}
				{text}
			</button>
		</div>
	);
}

/** Shows Telegram's native BackButton while mounted with a handler. */
export function useBackButton(onBack: (() => void) | null) {
	const ref = useRef(onBack);
	ref.current = onBack;
	const enabled = onBack !== null;
	useEffect(() => {
		if (!enabled || !inTelegram || !tg) return;
		const bb = tg.BackButton;
		const h = () => ref.current?.();
		bb.onClick(h);
		bb.show();
		return () => {
			bb.offClick(h);
			bb.hide();
		};
	}, [enabled]);
}

/* ───────── layout atoms ───────── */

export function Heading({
	light,
	bold,
	children,
}: {
	light: string;
	bold: string;
	children?: ReactNode;
}) {
	return (
		<header className="heading">
			<h1>
				<span>{light}</span>
				<b>{bold}</b>
			</h1>
			{children ? <div className="heading-side">{children}</div> : null}
		</header>
	);
}

export function SectionHead({
	title,
	children,
}: {
	title: string;
	children?: ReactNode;
}) {
	return (
		<div className="section-head">
			<h2>{title}</h2>
			{children}
		</div>
	);
}

export function Pill(props: {
	onClick: () => void;
	children: ReactNode;
	danger?: boolean;
	disabled?: boolean;
}) {
	return (
		<button
			type="button"
			className={`pill ${props.danger ? "danger" : ""}`}
			disabled={props.disabled}
			onClick={() => {
				haptic.select();
				props.onClick();
			}}
		>
			{props.children}
		</button>
	);
}

export function Note({
	tone = "info",
	children,
}: {
	tone?: "info" | "warn" | "bad" | "ok";
	children: ReactNode;
}) {
	const icon: Record<typeof tone, IconName> = {
		info: "shield",
		warn: "bolt",
		bad: "x",
		ok: "check",
	};
	return (
		<div className={`note note-${tone}`}>
			<Icon name={icon[tone]} size={18} />
			<div>{children}</div>
		</div>
	);
}

/* ───────── attribute rows ───────── */

export const SOURCE_META: Record<
	AttributeSource,
	{ label: string; icon: IconName }
> = {
	telegram: { label: "From Telegram", icon: "send" },
	issuer: { label: "From issuer", icon: "bank" },
	self: { label: "Self-declared", icon: "pen" },
};

const ATTR_ICON: Record<AttributeKey, IconName> = {
	first_name: "user",
	username: "at",
	is_premium: "star",
	language: "globe",
	tier: "door",
	age_over_18: "pen",
	valid_until: "calendar",
};

export function AttrRow({
	spec,
	sub,
	right,
	muted = false,
}: {
	spec: AttributeSpec;
	sub?: string;
	right?: ReactNode;
	muted?: boolean;
}) {
	return (
		<li className={`row ${muted ? "muted" : ""}`}>
			<span className={`bubble src-${spec.source}`}>
				<Icon name={ATTR_ICON[spec.key]} size={18} />
			</span>
			<span className="row-text">
				<b>{spec.label}</b>
				<small>{sub ?? SOURCE_META[spec.source].label}</small>
			</span>
			<span className="row-right">{right}</span>
		</li>
	);
}

export function HiddenValue() {
	return (
		<span className="hidden-value">
			<Icon name="eyeOff" size={15} />
			Hidden
		</span>
	);
}

export function Countdown({
	until,
	onExpire,
}: {
	until: string;
	onExpire?: () => void;
}) {
	const end = Date.parse(until);
	const [now, setNow] = useState(Date.now());
	const fired = useRef(false);
	useEffect(() => {
		const t = setInterval(() => setNow(Date.now()), 500);
		return () => clearInterval(t);
	}, []);
	const left = Math.max(0, end - now);
	useEffect(() => {
		if (left === 0 && !fired.current) {
			fired.current = true;
			onExpire?.();
		}
	}, [left, onExpire]);
	const m = Math.floor(left / 60_000);
	const s = Math.floor((left % 60_000) / 1000);
	return (
		<span className={`countdown ${left < 30_000 ? "low" : ""}`}>
			<Icon name="calendar" size={14} />
			{m}:{String(s).padStart(2, "0")} left
		</span>
	);
}

/* ───────── dark panel with colored tiles ───────── */

export function Panel({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<section className="panel">
			<h3>{title}</h3>
			{children}
		</section>
	);
}

export function Tiles({ children }: { children: ReactNode }) {
	return <div className="tiles">{children}</div>;
}

export function Tile({
	tone,
	label,
	value,
	icon,
}: {
	tone: Tone;
	label: string;
	value: ReactNode;
	icon?: IconName;
}) {
	return (
		<div className={`tile tile-${tone}`}>
			<span className="tile-label">{label}</span>
			<b className="tile-value">{value}</b>
			{icon ? <Icon name={icon} size={18} /> : null}
		</div>
	);
}

/* ───────── sheet ───────── */

export function Sheet(props: {
	open: boolean;
	onClose: () => void;
	title: string;
	children: ReactNode;
}) {
	if (!props.open) return null;
	return (
		<div className="sheet-backdrop">
			<button
				type="button"
				className="sheet-scrim"
				aria-label="Close"
				onClick={props.onClose}
			/>
			<div className="sheet" role="dialog" aria-modal="true">
				<div className="sheet-grip" />
				<h3 className="sheet-title">{props.title}</h3>
				{props.children}
			</div>
		</div>
	);
}

/* ───────── QR ───────── */

export function QrCode({
	value,
	caption,
}: {
	value: string;
	caption?: string;
}) {
	const { path, size } = useMemo(() => {
		const qr = qrcode(0, value.length > 300 ? "L" : "M");
		qr.addData(value);
		qr.make();
		const n = qr.getModuleCount();
		let d = "";
		for (let r = 0; r < n; r++) {
			for (let c = 0; c < n; c++) {
				if (qr.isDark(r, c)) d += `M${c + 3} ${r + 3}h1v1h-1z`;
			}
		}
		return { path: d, size: n + 6 };
	}, [value]);
	return (
		<figure className="qr">
			<svg
				viewBox={`0 0 ${size} ${size}`}
				shapeRendering="crispEdges"
				role="img"
				aria-label="QR code"
			>
				<rect width={size} height={size} fill="#fff" />
				<path d={path} fill="#111" />
			</svg>
			{caption ? <figcaption>{caption}</figcaption> : null}
		</figure>
	);
}

/* ───────── the pass ───────── */

const GROUPS: {
	source: AttributeSource;
	title: string;
	keys: AttributeKey[];
}[] = [
	{
		source: "telegram",
		title: "Telegram vouches",
		keys: ["is_premium", "language"],
	},
	{
		source: "issuer",
		title: "The issuer vouches",
		keys: ["tier", "valid_until"],
	},
	{ source: "self", title: "You said", keys: ["age_over_18"] },
];

const FACT_LABEL: Partial<Record<AttributeKey, string>> = {
	is_premium: "Premium",
	language: "Language",
	tier: "Access",
	valid_until: "Valid until",
	age_over_18: "Over 18",
};

function languageName(code: string): string {
	if (!code) return "None";
	try {
		return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
	} catch {
		return code.toUpperCase();
	}
}

function dateText(iso: string): string {
	const d = new Date(iso);
	return Number.isNaN(d.getTime())
		? iso
		: d.toLocaleDateString("en-GB", {
				day: "numeric",
				month: "short",
				year: "numeric",
			});
}

function factText(key: AttributeKey, value: string): string {
	if (key === "language") return languageName(value);
	if (key === "valid_until") return dateText(value);
	return formatValue(key, value);
}

const SEAL_TEXT: Record<CredentialState, string> = {
	none: "Signed by the issuer",
	checking: "Checking the issuer's signature",
	valid: "Signature checked on this phone",
	invalid: "Signature doesn't match",
	"stale-key": "Signed with an old issuer key",
};

/** The 80-byte BBS signature, drawn byte by byte. It changes every time you renew. */
function Seal({ signature }: { signature: string }) {
	const { d, width } = useMemo(() => {
		let bytes: Uint8Array;
		try {
			bytes = fromBase64Url(signature);
		} catch {
			bytes = new Uint8Array();
		}
		let path = "";
		bytes.forEach((b, i) => {
			const h = 4 + (b / 255) * 20;
			path += `M${i * 3} ${(24 - h) / 2}h2v${h}h-2z`;
		});
		return { d: path, width: bytes.length * 3 };
	}, [signature]);
	return (
		<svg
			className="seal"
			viewBox={`0 0 ${width || 1} 24`}
			preserveAspectRatio="none"
			aria-hidden="true"
		>
			<path d={d} />
		</svg>
	);
}

export function PassCard({
	credential,
	state,
}: {
	credential: Credential;
	state: CredentialState;
}) {
	const v = credential.values;
	const expired = new Date(v.valid_until).getTime() < Date.now();
	const initial = (v.first_name.trim().charAt(0) || "?").toUpperCase();
	return (
		<article className={`pass pass-${state}`}>
			<header className="pass-who">
				<span className="pass-avatar" aria-hidden="true">
					{initial}
				</span>
				<div>
					<h2 className="pass-name">{v.first_name}</h2>
					<p className="pass-handle">
						{v.username ? `@${v.username}` : "No username"}
					</p>
				</div>
			</header>

			{GROUPS.map((g) => (
				<section key={g.source} className="pass-group">
					<h3 className={`pass-group-title src-dot-${g.source}`}>{g.title}</h3>
					<dl>
						{g.keys.map((k) => (
							<div key={k} className="pass-fact">
								<dt>{FACT_LABEL[k]}</dt>
								<dd className={k === "valid_until" && expired ? "late" : ""}>
									{k === "valid_until" && expired
										? "Expired"
										: factText(k, v[k])}
								</dd>
							</div>
						))}
					</dl>
				</section>
			))}

			<footer className="pass-seal">
				<Seal signature={credential.signature} />
				<p>
					{state === "valid" ? <Icon name="check" size={14} /> : null}
					{SEAL_TEXT[state]}
					<span className="pass-issued">
						Issued {dateText(credential.issuedAt)}
					</span>
				</p>
			</footer>
		</article>
	);
}
