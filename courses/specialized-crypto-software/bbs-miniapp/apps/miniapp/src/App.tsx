import { decodeQr, type Presentation, parseLaunchParams } from "@me/protocol";
import { useCallback, useMemo, useState } from "react";
import { Issue } from "./screens/Issue";
import { Present, type PresentSource } from "./screens/Present";
import { type StartScan, Verify } from "./screens/Verify";
import { Wallet } from "./screens/Wallet";
import { PERSONAS, useSession } from "./session";
import { caps, haptic, inTelegram, scanQrNative, tg } from "./telegram";
import { Icon, type IconName, Note, Pill, Sheet } from "./ui";

type Tab = "wallet" | "verify";
type Overlay =
	| { kind: "issue" }
	| { kind: "present"; source: PresentSource }
	| null;

const launch = parseLaunchParams(
	window.location.search,
	tg?.initDataUnsafe.start_param,
);

const TABS: { id: Tab | "scan"; label: string; icon: IconName }[] = [
	{ id: "wallet", label: "My pass", icon: "card" },
	{ id: "scan", label: "Scan code", icon: "scan" },
	{ id: "verify", label: "Check someone", icon: "shield" },
];

export function App() {
	const { issuer, issuerError, persona, choosePersona } = useSession();
	const [tab, setTab] = useState<Tab>(
		launch.screen === "verify" ? "verify" : "wallet",
	);
	const [overlay, setOverlay] = useState<Overlay>(
		launch.screen === "present"
			? {
					kind: "present",
					source: { kind: "online", challengeId: launch.challengeId },
				}
			: null,
	);
	const [incoming, setIncoming] = useState<Presentation | null>(null);
	const [manualScan, setManualScan] = useState<{
		title: string;
		handle: (raw: string) => string | null;
	} | null>(null);
	const [manualText, setManualText] = useState("");
	const [manualError, setManualError] = useState<string | null>(null);

	const startScan: StartScan = useCallback((title, handle) => {
		haptic.tap("medium");
		const native = scanQrNative(title, (raw) => handle(raw) === null);
		if (!native) {
			setManualText("");
			setManualError(null);
			setManualScan({ title, handle });
		}
	}, []);

	/** Universal scanner: routes any BBS Pass QR or link to the right flow. */
	const scanAnything = () =>
		startScan("Scan a code", (raw) => {
			const d = decodeQr(raw);
			if (!d) return "That isn't a BBS Pass code.";
			if (d.kind === "challenge-link") {
				setOverlay({
					kind: "present",
					source: { kind: "online", challengeId: d.challengeId },
				});
			} else if (d.kind === "offline-challenge") {
				setOverlay({
					kind: "present",
					source: { kind: "offline", challenge: d.challenge },
				});
			} else {
				setOverlay(null);
				setTab("verify");
				setIncoming(d.presentation);
			}
			return null;
		});

	const submitManual = () => {
		if (!manualScan) return;
		const err = manualScan.handle(manualText);
		if (err) {
			haptic.error();
			setManualError(err);
		} else {
			haptic.success();
			setManualScan(null);
		}
	};

	const clearIncoming = useCallback(() => setIncoming(null), []);
	const resumeId = useMemo(
		() => (launch.screen === "verify" ? launch.challengeId : null),
		[],
	);
	const showDev = !inTelegram && issuer?.devAuthEnabled;
	const base = overlay === null && manualScan === null;

	return (
		<div className="app">
			{showDev ? (
				<div className="devbar">
					<span>Dev persona</span>
					<div className="personas">
						{PERSONAS.map((p) => (
							<button
								key={p.id}
								type="button"
								className={persona?.id === p.id ? "on" : ""}
								title={p.blurb}
								onClick={() => void choosePersona(p.id)}
							>
								<i>{p.label.charAt(0)}</i>
								{p.label}
							</button>
						))}
					</div>
				</div>
			) : null}
			{issuerError && !issuer ? (
				<div className="app-note">
					<Note tone="bad">Can't reach the issuer: {issuerError}</Note>
				</div>
			) : null}

			<main className={overlay ? "under-overlay" : ""}>
				<div hidden={tab !== "wallet"}>
					<Wallet
						active={base && tab === "wallet"}
						onIssue={() => setOverlay({ kind: "issue" })}
					/>
				</div>
				<div hidden={tab !== "verify"}>
					<Verify
						active={base && tab === "verify"}
						resumeId={resumeId}
						incoming={incoming}
						onIncomingHandled={clearIncoming}
						startScan={startScan}
					/>
				</div>
			</main>

			{overlay ? (
				<div
					className="overlay"
					key={
						overlay.kind === "present"
							? JSON.stringify(overlay.source)
							: "issue"
					}
				>
					{!inTelegram ? (
						<button
							type="button"
							className="back"
							aria-label="Back"
							onClick={() => setOverlay(null)}
						>
							<Icon name="back" />
						</button>
					) : null}
					{overlay.kind === "issue" ? (
						<Issue
							onClose={() => setOverlay(null)}
							onDone={() => {
								setOverlay(null);
								setTab("wallet");
							}}
						/>
					) : (
						<Present
							source={overlay.source}
							onClose={() => setOverlay(null)}
							onIssue={() => setOverlay({ kind: "issue" })}
						/>
					)}
				</div>
			) : null}

			<nav className="tabbar">
				{TABS.map((t) => (
					<button
						key={t.id}
						type="button"
						className={tab === t.id && !overlay ? "on" : ""}
						onClick={() => {
							haptic.select();
							if (t.id === "scan") return scanAnything();
							setOverlay(null);
							setTab(t.id);
						}}
					>
						<Icon name={t.icon} size={24} />
						<span>{t.label}</span>
					</button>
				))}
			</nav>

			<Sheet
				open={manualScan !== null}
				onClose={() => setManualScan(null)}
				title={manualScan?.title ?? ""}
			>
				<p className="body-text">
					{caps.scanQr ? "" : "No camera scanner here. "}Paste a t.me link or a{" "}
					<code>bbs1.</code> code.
				</p>
				<textarea
					className="paste"
					rows={4}
					value={manualText}
					placeholder="bbs1.c.eyJpZCI6…"
					onChange={(e) => setManualText(e.target.value)}
					spellCheck={false}
				/>
				{manualError ? <Note tone="bad">{manualError}</Note> : null}
				<div className="pill-row">
					<Pill
						onClick={async () => {
							try {
								setManualText(await navigator.clipboard.readText());
							} catch {
								setManualError("Can't read the clipboard here. Paste by hand.");
							}
						}}
					>
						<Icon name="copy" size={16} /> Paste
					</Pill>
					<button
						type="button"
						className="btn-primary ink small"
						disabled={!manualText.trim()}
						onClick={submitManual}
					>
						Continue
					</button>
				</div>
			</Sheet>
		</div>
	);
}
