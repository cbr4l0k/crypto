import type { AttributeKey, AttributeSource, PolicyId } from "@me/protocol";
import { type ReactNode, useMemo } from "react";
import { useNow } from "./live";

export type Tone = "coral" | "sun" | "sky" | "ink";

/* ───────── icons (24 viewBox, 1.8 stroke, round caps — same set as the miniapp) ───────── */

const ICONS = {
	card: "M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5zM3 10h18M7 15h3",
	scan: "M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16",
	shield: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4",
	chart: "M5 20V11M10 20V4M15 20v-8M20 20v-5",
	lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
	eyeOff:
		"M3 3l18 18M10.6 6.1A9.7 9.7 0 0 1 12 6c5 0 9 6 9 6a16 16 0 0 1-2.7 3.3M6.4 7.6C4.3 9.1 3 12 3 12s4 6 9 6c1.3 0 2.5-.3 3.5-.8M9.9 10a3 3 0 0 0 4.1 4.1",
	check: "M5 12.5l4.5 4.5L19 7",
	x: "M6 6l12 12M18 6L6 18",
	copy: "M9 9h11v11H9zM15 9V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h4",
	send: "M21 3L10 14M21 3l-6.5 18-4.5-7-7-4.5z",
	bank: "M4 20h16M6 20v-9M18 20v-9M10 20v-5h4v5M3 10l9-6 9 6",
	pen: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
	star: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
	door: "M6 21V4h12v17M3.5 21h17M14.5 12.5v.01",
	id: "M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5zM14 10h4M14 14h3M9 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 16c.6-1.3 1.7-2 3-2s2.4.7 3 2",
	calendar: "M4 6h16v15H4zM4 10.5h16M8.5 3.5V8M15.5 3.5V8",
	clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
	globe:
		"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.5 9h17M3.5 15h17M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z",
	at: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1",
	user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5",
	users:
		"M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c1-3.2 3.5-5 6.5-5s5.5 1.8 6.5 5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 15.2c1.6.7 2.8 2.3 3.5 4.8",
	refresh: "M20 12a8 8 0 1 1-2.3-5.7M20 4.5V9h-4.5",
	key: "M14.5 9.5a5 5 0 1 0-1.4 3.5L20 20M17 17l2-2",
	bolt: "M13 3L5 13.5h6L10 21l8-10.5h-6z",
	chat: "M4 5h16v11H9l-5 4z",
	power: "M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0",
	alert: "M12 4L2.5 20h19zM12 10v4.5M12 17.5v.01",
	sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5V4M12 20v1.5M4.6 4.6l1 1M18.4 18.4l1 1M2.5 12H4M20 12h1.5M4.6 19.4l1-1M18.4 5.6l1-1",
	play: "M8 5.5v13l10.5-6.5z",
	moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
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

/* ───────── vocabulary ───────── */

export const POLICY_LOOK: Record<PolicyId, { icon: IconName; tone: Tone }> = {
	premium: { icon: "star", tone: "sky" },
	adult: { icon: "calendar", tone: "sun" },
	"speaker-door": { icon: "door", tone: "coral" },
	"full-profile": { icon: "id", tone: "ink" },
};

export const ATTR_ICON: Record<AttributeKey, IconName> = {
	first_name: "user",
	username: "at",
	is_premium: "star",
	language: "globe",
	tier: "door",
	age_over_18: "pen",
	valid_until: "calendar",
};

export const SOURCE_META: Record<
	AttributeSource,
	{ label: string; icon: IconName }
> = {
	telegram: { label: "From Telegram", icon: "send" },
	issuer: { label: "From the issuer", icon: "bank" },
	self: { label: "Self-declared", icon: "pen" },
};

/* ───────── formatting ───────── */

export const fmtInt = (n: number) => n.toLocaleString("en-US");

export function fmtMs(ms: number): string {
	if (!Number.isFinite(ms) || ms <= 0) return "0 ms";
	return ms < 10 ? `${ms.toFixed(1)} ms` : `${Math.round(ms)} ms`;
}

export function fmtDuration(sec: number): string {
	const s = Math.max(0, Math.floor(sec));
	const d = Math.floor(s / 86_400);
	const h = Math.floor((s % 86_400) / 3600);
	const m = Math.floor((s % 3600) / 60);
	if (d) return `${d}d ${h}h`;
	if (h) return `${h}h ${m}m`;
	if (m) return `${m}m ${s % 60}s`;
	return `${s}s`;
}

export function clock(ts: number): string {
	return new Date(ts).toLocaleTimeString("en-GB", {
		hour: "2-digit",
		minute: "2-digit",
	});
}

export function Ago({ ts }: { ts: number }) {
	const now = useNow();
	const s = Math.max(0, Math.round((now - ts) / 1000));
	const text =
		s < 5
			? "just now"
			: s < 60
				? `${s}s ago`
				: s < 3600
					? `${Math.floor(s / 60)}m ago`
					: clock(ts);
	return <time dateTime={new Date(ts).toISOString()}>{text}</time>;
}

export function Countdown({ until }: { until: number }) {
	const now = useNow();
	const left = Math.max(0, until - now);
	const m = Math.floor(left / 60_000);
	const s = Math.floor((left % 60_000) / 1000);
	return (
		<span className={`countdown ${left < 30_000 ? "low" : ""}`}>
			<Icon name="clock" size={14} />
			{left === 0 ? "Expiring" : `${m}:${String(s).padStart(2, "0")} left`}
		</span>
	);
}

/* ───────── layout atoms ───────── */

export function SectionHead({
	title,
	sub,
	children,
}: {
	title: string;
	sub?: ReactNode;
	children?: ReactNode;
}) {
	return (
		<div className="section-head">
			<div>
				<h2>{title}</h2>
				{sub ? <p className="body-text">{sub}</p> : null}
			</div>
			{children}
		</div>
	);
}

export function Tile({
	tone,
	label,
	value,
	sub,
	icon,
}: {
	tone: Tone;
	label: string;
	value: ReactNode;
	sub?: string;
	icon: IconName;
}) {
	return (
		<div className={`tile tile-${tone}`}>
			<span className="tile-label">{label}</span>
			<b className="tile-value">{value}</b>
			<span className="tile-foot">
				<Icon name={icon} size={18} />
				{sub ? <small>{sub}</small> : null}
			</span>
		</div>
	);
}

/* ───────── seal: bytes drawn as bars ───────── */

export function fromBase64Url(text: string): Uint8Array {
	try {
		const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
		const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
		return Uint8Array.from(bin, (c) => c.charCodeAt(0));
	} catch {
		return new Uint8Array();
	}
}

export const toHex = (bytes: Uint8Array) =>
	Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export function Seal({ bytes }: { bytes: Uint8Array }) {
	const { d, width } = useMemo(() => {
		let path = "";
		bytes.forEach((b, i) => {
			const h = 4 + (b / 255) * 20;
			path += `M${i * 3} ${(24 - h) / 2}h2v${h}h-2z`;
		});
		return { d: path, width: bytes.length * 3 };
	}, [bytes]);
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
