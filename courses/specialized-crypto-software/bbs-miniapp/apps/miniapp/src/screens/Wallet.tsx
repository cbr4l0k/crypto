import { POLICY_BY_ID } from "@me/protocol";
import { useState } from "react";
import { useSession } from "../session";
import { haptic, inTelegram } from "../telegram";
import {
	Heading,
	Icon,
	Note,
	PassCard,
	Pill,
	PrimaryAction,
	SectionHead,
} from "../ui";

function dayLabel(iso: string) {
	return new Date(iso).toLocaleDateString(undefined, {
		day: "2-digit",
		month: "long",
	});
}

export function Wallet({
	active,
	onIssue,
}: {
	active: boolean;
	onIssue: () => void;
}) {
	const {
		credential,
		credentialState,
		clearCredential,
		canAuth,
		issuer,
		history,
		clearHistory,
	} = useSession();
	const [confirmClear, setConfirmClear] = useState(false);

	if (!credential) {
		return (
			<section className="screen">
				<Heading light="Your" bold="Pass" />
				<button
					type="button"
					className="pass-empty"
					disabled={!canAuth}
					onClick={onIssue}
				>
					<Icon name="plus" size={26} />
					<span>Get a pass</span>
				</button>
				<p className="body-text">
					The issuer signs 7 facts about you. The pass stays on this phone, and
					each check shares only the facts it asks for.
				</p>
				{!canAuth ? (
					<Note tone="warn">
						{inTelegram
							? "Waiting for Telegram sign-in."
							: issuer?.devAuthEnabled
								? "Pick a dev persona at the top to sign in."
								: "Open this in Telegram to get a pass. Offline checks still work here."}
					</Note>
				) : null}
				{active && canAuth ? (
					<PrimaryAction text="Get my pass" onClick={onIssue} />
				) : null}
			</section>
		);
	}

	const days = new Map<string, typeof history>();
	for (const h of history) {
		const d = dayLabel(h.at);
		days.set(d, [...(days.get(d) ?? []), h]);
	}

	return (
		<section className="screen">
			<Heading light="Your" bold="Pass">
				<Pill onClick={onIssue} disabled={!canAuth}>
					<Icon name="refresh" size={15} /> Renew
				</Pill>
			</Heading>

			<PassCard credential={credential} state={credentialState} />

			{credentialState === "stale-key" ? (
				<Note tone="warn">
					The issuer changed its key. Get a new pass to keep using it.
				</Note>
			) : null}
			{credentialState === "invalid" ? (
				<Note tone="bad">
					The signature on this pass doesn't check out. Remove it and get a new
					one.
				</Note>
			) : null}

			<SectionHead title="Activity">
				{history.length ? <Pill onClick={clearHistory}>Clear</Pill> : null}
			</SectionHead>
			{history.length === 0 ? (
				<p className="body-text">
					No proofs shared yet. Scan a request to make one.
				</p>
			) : (
				[...days].map(([day, entries]) => (
					<div key={day}>
						<p className="day">{day}</p>
						<ul className="rows">
							{entries.map((h) => (
								<li key={h.at} className="row">
									<span
										className={`bubble ${h.mode === "online" ? "src-telegram" : "src-self"}`}
									>
										<Icon
											name={h.mode === "online" ? "send" : "scan"}
											size={18}
										/>
									</span>
									<span className="row-text">
										<b>{h.verifier}</b>
										<small>
											{POLICY_BY_ID[h.policyId].title} ·{" "}
											{new Date(h.at).toLocaleTimeString(undefined, {
												hour: "2-digit",
												minute: "2-digit",
											})}
										</small>
									</span>
									<span className="row-right">
										<b>{h.shown}</b>
										<small> of 7</small>
									</span>
								</li>
							))}
						</ul>
					</div>
				))
			)}

			<button
				type="button"
				className={`text-btn ${confirmClear ? "danger" : ""}`}
				onClick={() => {
					if (!confirmClear) return setConfirmClear(true);
					haptic.warn();
					clearCredential();
					setConfirmClear(false);
				}}
			>
				<Icon name="trash" size={16} />
				{confirmClear
					? "Tap again to remove this pass"
					: "Remove pass from this phone"}
			</button>
		</section>
	);
}
