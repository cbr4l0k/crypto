import {
	ATTRIBUTES,
	type AttributeKey,
	type Challenge,
	canSatisfyChallenge,
	defaultDisclosure,
	encodeOfflinePresentationQr,
	fromBase64Url,
	POLICY_BY_ID,
	present,
	type VerificationResult,
} from "@me/protocol";
import { useEffect, useMemo, useState } from "react";
import { FlowModal, nextPaint, useFlow } from "../flow";
import { errorText, useSession } from "../session";
import { biometricAvailable, biometricGate, haptic } from "../telegram";
import {
	AttrRow,
	Countdown,
	formatValue,
	Heading,
	HiddenValue,
	Icon,
	Note,
	Panel,
	POLICY_LOOK,
	PrimaryAction,
	proofSize,
	QrCode,
	SectionHead,
	Tile,
	Tiles,
	useBackButton,
} from "../ui";

export type PresentSource =
	| { kind: "online"; challengeId: string }
	| { kind: "offline"; challenge: Challenge };

type Phase =
	| { name: "loading" }
	| { name: "error"; message: string }
	| { name: "consent"; challenge: Challenge }
	| { name: "proving"; challenge: Challenge }
	| {
			name: "sent";
			challenge: Challenge;
			result: VerificationResult;
			ms: number;
			bytes: number;
	  }
	| {
			name: "qr";
			challenge: Challenge;
			payload: string;
			ms: number;
			bytes: number;
	  };

export function Present({
	source,
	onClose,
	onIssue,
}: {
	source: PresentSource;
	onClose: () => void;
	onIssue: () => void;
}) {
	const { api, issuer, credential, credentialState, addHistory } = useSession();
	const [phase, setPhase] = useState<Phase>({ name: "loading" });
	const [optional, setOptional] = useState<Set<AttributeKey>>(new Set());
	const [useBio, setUseBio] = useState(false);
	const [bioAvailable, setBioAvailable] = useState(false);
	useBackButton(phase.name === "proving" ? null : onClose);
	const verifierName =
		("challenge" in phase ? phase.challenge.verifierLabel : undefined) ??
		"Verifier";
	const flow = useFlow(
		[
			{ label: "Your phone", icon: "user", tone: "coral" },
			{ label: verifierName, icon: "shield", tone: "sky" },
		],
		source.kind === "online" ? 4 : 3,
	);

	useEffect(() => {
		void biometricAvailable().then((ok) => {
			setBioAvailable(ok);
			setUseBio(ok);
		});
	}, []);

	useEffect(() => {
		if (source.kind === "offline") {
			setPhase({ name: "consent", challenge: source.challenge });
			return;
		}
		api
			.getChallenge(source.challengeId)
			.then(({ challenge, status }) => {
				if (status === "verified")
					setPhase({
						name: "error",
						message: "Someone already answered this request.",
					});
				else if (status === "expired")
					setPhase({ name: "error", message: "This request has expired." });
				else setPhase({ name: "consent", challenge });
			})
			.catch((err: unknown) =>
				setPhase({ name: "error", message: errorText(err) }),
			);
	}, [api, source]);

	const challenge = "challenge" in phase ? phase.challenge : null;
	const disclose = useMemo(() => {
		if (!challenge) return new Set<AttributeKey>();
		return new Set<AttributeKey>([
			...defaultDisclosure(challenge),
			...challenge.optional.filter((k) => optional.has(k)),
		]);
	}, [challenge, optional]);

	const precheck =
		challenge && credential ? canSatisfyChallenge(credential, challenge) : null;
	const hidden = ATTRIBUTES.length - disclose.size;

	const generate = async () => {
		if (!challenge || !credential || !issuer) return;
		if (
			useBio &&
			!(await biometricGate("Confirm sharing a proof from your BBS Pass"))
		) {
			haptic.error();
			return;
		}
		haptic.tap("heavy");
		setPhase({ name: "proving", challenge });
		const n = disclose.size;
		try {
			const building = flow.step({
				from: "left",
				title: "Your phone builds a proof",
				detail: `It proves the issuer's seal is genuine while keeping ${hidden} of 7 details hidden. The seal itself never leaves your phone.`,
			});
			await nextPaint();
			const t0 = performance.now();
			const presentation = present(issuer, credential, challenge, [
				...disclose,
			]);
			const ms = Math.round(performance.now() - t0);
			const bytes = fromBase64Url(presentation.proof).length;
			await building;

			if (source.kind === "offline") {
				const payload = encodeOfflinePresentationQr(presentation);
				await flow.step({
					from: "left",
					to: "right",
					payload: "QR code",
					title: "Packed into a QR code",
					detail: `${n} details and a ${bytes}-byte proof, ready to be scanned. Nothing goes over the internet.`,
				});
				await flow.done({
					from: "left",
					title: "Show it to the verifier",
					detail: `Proof built in ${ms} ms. Their phone checks it with the issuer's public key.`,
				});
				setPhase({ name: "qr", challenge, payload, ms, bytes });
			} else {
				// Anonymous: the API client sends NO Authorization header on this call.
				const [res] = await Promise.all([
					api.submitPresentation(challenge.id, presentation),
					flow.step({
						from: "left",
						to: "right",
						payload: `${n} details + proof`,
						title: `Sending only ${n} details`,
						detail: `Just what you picked and a ${bytes}-byte proof. No name tag, no Telegram ID, nothing to link it to you.`,
					}),
				]);
				await flow.step({
					from: "right",
					title: "The verifier checks it",
					detail:
						"They use the issuer's public key. They don't need to ask you or the issuer anything.",
				});
				await flow.done({
					from: "right",
					title: "Accepted",
					detail: `${verifierName} confirmed your proof without learning the other ${hidden} details.`,
				});
				setPhase({ name: "sent", challenge, result: res.result, ms, bytes });
			}
			addHistory({
				at: new Date().toISOString(),
				verifier: verifierName,
				policyId: challenge.policyId,
				shown: n,
				mode: source.kind,
			});
		} catch (err) {
			flow.fail(errorText(err));
			setPhase({ name: "consent", challenge });
		}
	};

	if (phase.name === "loading") {
		return (
			<section className="screen center">
				<span className="spinner big" />
			</section>
		);
	}
	if (phase.name === "error") {
		return (
			<section className="screen">
				<Heading light="Proof" bold="Request" />
				<Note tone="bad">{phase.message}</Note>
				<PrimaryAction text="Close" onClick={onClose} />
			</section>
		);
	}

	const c = phase.challenge;
	const policy = POLICY_BY_ID[c.policyId];
	const look = POLICY_LOOK[c.policyId];
	const verifier = c.verifierLabel ?? "Unnamed verifier";

	if (phase.name === "sent" || phase.name === "qr") {
		const shown = ATTRIBUTES.length - (phase.bytes - 272) / 32;
		return (
			<section className="screen">
				<Heading
					light="Proof"
					bold={phase.name === "sent" ? "Sent" : "Ready"}
				/>
				{phase.name === "qr" ? (
					<QrCode value={phase.payload} caption={`Show this to ${verifier}`} />
				) : (
					<div className="done-mark">
						<Icon name="check" size={34} />
						<p>
							{verifier} got {phase.result.disclosedCount} of 7 details and
							nothing that identifies you.
						</p>
					</div>
				)}
				<Panel title="Proof details">
					<Tiles>
						<Tile
							tone="coral"
							label="Made in"
							value={`${phase.ms} ms`}
							icon="bolt"
						/>
						<Tile
							tone="sun"
							label="Size"
							value={`${phase.bytes} B`}
							icon="key"
						/>
						<Tile
							tone="sky"
							label="Shared"
							value={`${shown} of 7`}
							icon="eyeOff"
						/>
					</Tiles>
				</Panel>
				<PrimaryAction text="Done" onClick={onClose} />
			</section>
		);
	}

	const proving = phase.name === "proving";
	return (
		<section className="screen">
			<Heading light="Proof" bold="Request">
				<Countdown until={c.expiresAt} />
			</Heading>

			<div className="request-card">
				<span className={`bubble big tone-${look.tone}`}>
					<Icon name={look.icon} />
				</span>
				<span className="row-text">
					<b>{policy.title}</b>
					<small>
						{verifier} ·{" "}
						{source.kind === "online"
							? "over the internet"
							: "in person, by QR"}
					</small>
				</span>
			</div>

			{!credential ? (
				<>
					<Note tone="warn">You need a pass on this phone first.</Note>
					<PrimaryAction text="Get my pass" onClick={onIssue} />
				</>
			) : (
				<>
					<SectionHead title="You share" />
					<ul className="rows">
						{ATTRIBUTES.map((a) => {
							const required = c.required.includes(a.key);
							const isOptional = c.optional.includes(a.key);
							const on = disclose.has(a.key);
							const value = formatValue(a.key, credential.values[a.key]);
							if (required) {
								return (
									<AttrRow
										key={a.key}
										spec={a}
										sub="Required"
										right={
											<span className="locked">
												<b>{value}</b>
												<Icon name="lock" size={14} />
											</span>
										}
									/>
								);
							}
							if (isOptional) {
								return (
									<AttrRow
										key={a.key}
										spec={a}
										sub={on ? value : "Optional"}
										right={
											<label className="switch">
												<input
													type="checkbox"
													checked={on}
													disabled={proving}
													onChange={(e) => {
														haptic.select();
														const next = new Set(optional);
														if (e.target.checked) next.add(a.key);
														else next.delete(a.key);
														setOptional(next);
													}}
												/>
												<span />
											</label>
										}
									/>
								);
							}
							return (
								<AttrRow
									key={a.key}
									spec={a}
									sub="Not asked"
									muted
									right={<HiddenValue />}
								/>
							);
						})}
					</ul>

					{bioAvailable ? (
						<ul className="rows">
							<li className="row">
								<span className="bubble tone-ink">
									<Icon name="lock" size={18} />
								</span>
								<span className="row-text">
									<b>Confirm with biometrics</b>
									<small>Before the proof leaves this phone</small>
								</span>
								<span className="row-right">
									<label className="switch">
										<input
											type="checkbox"
											checked={useBio}
											onChange={(e) => setUseBio(e.target.checked)}
										/>
										<span />
									</label>
								</span>
							</li>
						</ul>
					) : null}

					{precheck && !precheck.ok ? (
						<Note tone="bad">{precheck.reason}</Note>
					) : null}
					{credentialState === "invalid" || credentialState === "stale-key" ? (
						<Note tone="warn">
							Your pass doesn't match the issuer's current key. Get a new one
							first.
						</Note>
					) : null}

					<Panel title="Your proof">
						<Tiles>
							<Tile tone="coral" label="Shared" value={disclose.size} />
							<Tile tone="sky" label="Hidden" value={hidden} />
							<Tile tone="sun" label="Bytes" value={proofSize(hidden)} />
						</Tiles>
						<p className="panel-note">
							272 + 32 × {hidden} hidden = {proofSize(hidden)} bytes
						</p>
					</Panel>

					<PrimaryAction
						text={
							proving
								? "Proving"
								: source.kind === "online"
									? "Send proof"
									: "Show proof QR"
						}
						busy={proving}
						disabled={
							!precheck?.ok || !issuer || credentialState === "stale-key"
						}
						tone="go"
						onClick={generate}
					/>
				</>
			)}
			<FlowModal flow={flow} />
		</section>
	);
}
