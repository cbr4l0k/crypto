import {
	ATTRIBUTE_BY_KEY,
	ATTRIBUTES,
	type AttributeKey,
	type Challenge,
	type ChallengeStatus,
	createOfflineChallenge,
	decodeQr,
	encodeOfflineChallengeQr,
	encodeOnlineChallengeLink,
	type IssuerInfo,
	POLICIES,
	POLICY_BY_ID,
	type PolicyId,
	type Presentation,
	type VerificationResult,
	verifyPresentation,
} from "@me/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Actor, FlowModal, nextPaint, useFlow } from "../flow";
import { errorText, useSession } from "../session";
import { store } from "../storage";
import { haptic, inTelegram, shareLink } from "../telegram";
import {
	AttrRow,
	Countdown,
	formatValue,
	Heading,
	Icon,
	Note,
	Panel,
	Pill,
	POLICY_LOOK,
	PrimaryAction,
	QrCode,
	SectionHead,
	Tile,
	Tiles,
	type Tone,
} from "../ui";

const ACTORS: [Actor, Actor] = [
	{ label: "Holder", icon: "user", tone: "coral" },
	{ label: "You", icon: "shield", tone: "sky" },
];

export type StartScan = (
	title: string,
	handle: (raw: string) => string | null,
) => void;

type Outcome =
	| { ok: true; result: VerificationResult; ms?: number }
	| { ok: false; message: string };

type VerifySession =
	| {
			kind: "online";
			challenge: Challenge;
			link: string;
			status: ChallengeStatus;
			result?: VerificationResult;
	  }
	| { kind: "offline"; challenge: Challenge; qr: string; outcome?: Outcome };

const TILE_TONES: Tone[] = ["coral", "sun", "sky"];

export function Verify({
	active,
	resumeId,
	incoming,
	onIncomingHandled,
	startScan,
}: {
	active: boolean;
	resumeId: string | null;
	incoming: Presentation | null;
	onIncomingHandled: () => void;
	startScan: StartScan;
}) {
	const { api, issuer, canAuth, holderName } = useSession();
	const [mode, setMode] = useState<"online" | "offline">(
		canAuth ? "online" : "offline",
	);
	const [policyId, setPolicyId] = useState<PolicyId>("premium");
	const [session, setSession] = useState<VerifySession | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (canAuth) setMode("online");
	}, [canAuth]);

	const linkFor = useCallback(
		(id: string) =>
			encodeOnlineChallengeLink(
				id,
				issuer?.botUsername ?? null,
				issuer?.miniAppShortName ?? null,
			),
		[issuer],
	);

	// Resume a live request opened from the bot ("Show QR & Live Status").
	useEffect(() => {
		if (!resumeId) return;
		api
			.getChallenge(resumeId, true)
			.then((r) =>
				setSession({
					kind: "online",
					challenge: r.challenge,
					link: linkFor(r.challenge.id),
					status: r.status,
					result: r.result,
				}),
			)
			.catch((err: unknown) => setError(errorText(err)));
	}, [api, resumeId, linkFor]);

	const flow = useFlow(ACTORS, 3);
	const { step: flowStep, done: flowDone, fail: flowFail } = flow;
	const settling = useRef(false);

	// Poll once a second until the online request settles.
	const pollingId =
		session?.kind === "online" && session.status === "pending"
			? session.challenge.id
			: null;
	useEffect(() => {
		if (!pollingId) return;
		const t = setInterval(() => {
			if (settling.current) return;
			api
				.getChallenge(pollingId, true)
				.then(async (r) => {
					if (r.status === "pending" || settling.current) return;
					settling.current = true;
					if (r.status === "verified" && r.result) {
						const res = r.result;
						await flowStep({
							from: "left",
							to: "right",
							payload: `${res.disclosedCount} details + proof`,
							title: "A proof arrived",
							detail:
								"Someone answered anonymously. You get only the details they chose to share, never their Telegram ID.",
						});
						await flowStep({
							from: "right",
							title: "Checked against the issuer's key",
							detail: `The ${res.proofBytes}-byte proof was verified with the issuer's public key, and this request was closed so it can't be answered twice.`,
						});
						await flowDone({
							from: "right",
							title: "Check passed",
							detail: `${res.disclosedCount} details proven, ${res.undisclosedCount} kept hidden.`,
						});
					}
					setSession((s) =>
						s?.kind === "online" && s.challenge.id === pollingId
							? { ...s, status: r.status, result: r.result }
							: s,
					);
					settling.current = false;
				})
				.catch(() => undefined);
		}, 1000);
		return () => clearInterval(t);
	}, [api, pollingId, flowStep, flowDone]);

	const checkOffline = async (
		current: Extract<VerifySession, { kind: "offline" }>,
		p: Presentation,
		info: IssuerInfo,
	) => {
		const { challenge } = current;
		await flowStep({
			from: "left",
			to: "right",
			payload: `${p.disclosed.length} details + proof`,
			title: "Proof scanned",
			detail:
				"It came by camera, not the internet. It answers the exact request you just showed, so it can't be an old one replayed.",
		});
		const checking = flowStep({
			from: "right",
			title: "Checking the issuer's seal",
			detail:
				"This phone verifies the proof with the issuer's public key it saved earlier. No network needed.",
		});
		await nextPaint();
		const t0 = performance.now();
		const out = verifyPresentation(info, challenge, p);
		const ms = Math.round(performance.now() - t0);
		await checking;
		if (out.ok) {
			store.markConsumed(challenge.id, Date.parse(challenge.expiresAt));
			await flowDone({
				from: "right",
				title: "Check passed",
				detail: `Verified in ${ms} ms. ${out.result.undisclosedCount} details stayed hidden.`,
			});
			setSession({ ...current, outcome: { ok: true, result: out.result, ms } });
		} else {
			flowFail(`${out.message} (${out.code})`);
			setSession({
				...current,
				outcome: { ok: false, message: `${out.message} (${out.code})` },
			});
		}
	};

	const verifyOffline = (p: Presentation): string | null => {
		if (session?.kind !== "offline" || !issuer)
			return "Start an in-person check first, then scan the proof.";
		if (p.challengeId !== session.challenge.id)
			return "This proof answers a different request.";
		if (store.isConsumed(session.challenge.id)) {
			setSession({
				...session,
				outcome: {
					ok: false,
					message: "This request was already used. Replays are blocked.",
				},
			});
			haptic.error();
			return null;
		}
		void checkOffline(session, p, issuer);
		return null;
	};
	const verifyOfflineRef = useRef(verifyOffline);
	verifyOfflineRef.current = verifyOffline;

	useEffect(() => {
		if (!incoming) return;
		const err = verifyOfflineRef.current(incoming);
		if (err) setError(err);
		onIncomingHandled();
	}, [incoming, onIncomingHandled]);

	const create = async () => {
		setError(null);
		if (!issuer) return setError("Issuer details haven't loaded yet.");
		haptic.tap("medium");
		if (mode === "offline") {
			const challenge = createOfflineChallenge(issuer, policyId, {
				verifierLabel: holderName
					? `${holderName} (in person)`
					: "In-person check",
			});
			setSession({
				kind: "offline",
				challenge,
				qr: encodeOfflineChallengeQr(challenge),
			});
			return;
		}
		setBusy(true);
		try {
			const res = await api.createChallenge({ policyId });
			setSession({
				kind: "online",
				challenge: res.challenge,
				link: res.qrPayload,
				status: "pending",
			});
		} catch (err) {
			haptic.error();
			setError(errorText(err));
		} finally {
			setBusy(false);
		}
	};

	const scanProof = () =>
		startScan("Scan the proof", (raw) => {
			const d = decodeQr(raw);
			if (d?.kind !== "offline-presentation")
				return "That isn't a BBS Pass proof (bbs1.p…).";
			return verifyOffline(d.presentation);
		});

	const reset = () => {
		setSession(null);
		setError(null);
	};

	/* ── live / result ── */
	if (session) {
		const policy = POLICY_BY_ID[session.challenge.policyId];
		const look = POLICY_LOOK[session.challenge.policyId];
		const result =
			session.kind === "online"
				? session.status === "verified"
					? session.result
					: undefined
				: session.outcome?.ok
					? session.outcome.result
					: undefined;
		const failure =
			session.kind === "online"
				? session.status === "expired"
					? "Nobody answered before the request expired."
					: null
				: session.outcome && !session.outcome.ok
					? session.outcome.message
					: null;
		const ms =
			session.kind === "offline" && session.outcome?.ok
				? session.outcome.ms
				: undefined;
		const pending = !result && !failure;
		const devLink =
			session.kind === "online" && !session.link.startsWith("https://");
		const holderUrl = `${location.origin}${location.pathname}?startapp=v_${session.challenge.id}`;

		return (
			<section className="screen">
				<Heading
					light={pending ? "Waiting" : "Check"}
					bold={result ? "Passed" : failure ? "Failed" : "for proof"}
				>
					{pending ? <Countdown until={session.challenge.expiresAt} /> : null}
				</Heading>

				<div className="request-card">
					<span className={`bubble big tone-${look.tone}`}>
						<Icon name={look.icon} />
					</span>
					<span className="row-text">
						<b>{policy.title}</b>
						<small>
							{session.kind === "online"
								? "Over the internet"
								: "In person, checked on this phone"}
						</small>
					</span>
				</div>

				{result ? (
					<Panel title="They proved">
						<Tiles>
							{(
								Object.entries(result.disclosed) as [AttributeKey, string][]
							).map(([k, v], i) => (
								<Tile
									key={k}
									tone={TILE_TONES[i % 3] ?? "coral"}
									label={ATTRIBUTE_BY_KEY[k].label}
									value={formatValue(k, v)}
								/>
							))}
						</Tiles>
						<p className="panel-note">
							{result.undisclosedCount} stayed hidden:{" "}
							{result.hiddenKeys
								.map((k) => ATTRIBUTE_BY_KEY[k].label)
								.join(", ")}
							.
						</p>
						<p className="panel-note">
							{result.proofBytes} byte proof
							{ms !== undefined ? `, checked in ${ms} ms` : ""} ·{" "}
							{new Date(result.verifiedAt).toLocaleTimeString()}
						</p>
					</Panel>
				) : failure ? (
					<div className="done-mark bad">
						<Icon name="x" size={34} />
						<p>{failure}</p>
					</div>
				) : (
					<>
						<QrCode
							value={session.kind === "online" ? session.link : session.qr}
							caption={
								session.kind === "online"
									? "The holder scans this in BBS Pass"
									: "The holder scans this, then shows you theirs"
							}
						/>
						{session.kind === "online" ? (
							<>
								<p className="waiting">
									<span className="spinner" /> Checking every second
								</p>
								<div className="pill-row">
									{devLink ? (
										<a
											className="pill"
											href={holderUrl}
											target="_blank"
											rel="noreferrer"
										>
											<Icon name="link" size={16} /> Open as holder
										</a>
									) : (
										<Pill
											onClick={() =>
												shareLink(
													session.link,
													`Prove "${policy.title}" with your BBS Pass`,
												)
											}
										>
											<Icon name="share" size={16} /> Share
										</Pill>
									)}
									<Pill
										onClick={() =>
											void navigator.clipboard?.writeText(session.link)
										}
									>
										<Icon name="copy" size={16} /> Copy{" "}
										{devLink ? "code" : "link"}
									</Pill>
								</div>
								{devLink ? (
									<Note>
										No bot in dev mode, so there's no t.me link. Open the holder
										tab and switch persona, or paste <code>{session.link}</code>{" "}
										into Scan.
									</Note>
								) : null}
							</>
						) : null}
					</>
				)}

				{error ? <Note tone="bad">{error}</Note> : null}

				{active ? (
					session.kind === "offline" && pending ? (
						<PrimaryAction
							text="Scan their proof"
							onClick={scanProof}
							tone="go"
						/>
					) : (
						<PrimaryAction
							text={pending ? "Cancel" : "New check"}
							onClick={reset}
						/>
					)
				) : null}
				<FlowModal flow={flow} />
			</section>
		);
	}

	/* ── setup ── */
	const selected = POLICY_BY_ID[policyId];
	return (
		<section className="screen">
			<Heading light="New" bold="Check" />

			<div className="texttabs" role="tablist">
				{(["online", "offline"] as const).map((m) => (
					<button
						key={m}
						type="button"
						role="tab"
						aria-selected={mode === m}
						className={mode === m ? "on" : ""}
						onClick={() => {
							haptic.select();
							setMode(m);
						}}
					>
						{m === "online" ? "Online" : "In person"}
					</button>
				))}
			</div>
			<p className="body-text">
				{mode === "online"
					? "The holder answers from anywhere. You see the result here."
					: "Face to face, QR to QR. Checked on this phone, no internet needed."}
			</p>

			<div className="policy-strip">
				{POLICIES.map((p) => {
					const look = POLICY_LOOK[p.id];
					return (
						<button
							key={p.id}
							type="button"
							className={`policy tone-${look.tone} ${policyId === p.id ? "on" : ""}`}
							aria-pressed={policyId === p.id}
							onClick={(e) => {
								haptic.select();
								setPolicyId(p.id);
								e.currentTarget.scrollIntoView({
									behavior: "smooth",
									block: "nearest",
									inline: "nearest",
								});
							}}
						>
							<Icon name={look.icon} />
							<span>{p.title}</span>
							<small>{p.required.length} required</small>
						</button>
					);
				})}
			</div>

			<SectionHead title="They share" />
			<p className="body-text">{selected.description}</p>
			<ul className="rows">
				{ATTRIBUTES.filter(
					(a) =>
						selected.required.includes(a.key) ||
						selected.optional.includes(a.key),
				).map((a) => (
					<AttrRow
						key={a.key}
						spec={a}
						right={
							selected.required.includes(a.key) ? (
								<span className="locked">
									<b>Required</b>
									<Icon name="lock" size={14} />
								</span>
							) : (
								<span className="soft">If they choose</span>
							)
						}
					/>
				))}
			</ul>

			{mode === "online" && !canAuth ? (
				<Note tone="warn">
					Online checks need you signed in
					{inTelegram ? "" : " (open in Telegram or pick a dev persona)"}.
					In-person checks work anywhere.
				</Note>
			) : null}
			{!issuer ? (
				<Note tone="warn">
					Connect once so the issuer key can be saved for offline checks.
				</Note>
			) : null}
			{error ? <Note tone="bad">{error}</Note> : null}

			{active ? (
				<PrimaryAction
					text={mode === "online" ? "Create request" : "Show request QR"}
					busy={busy}
					disabled={!issuer || (mode === "online" && !canAuth)}
					onClick={create}
				/>
			) : null}
			<FlowModal flow={flow} />
		</section>
	);
}
