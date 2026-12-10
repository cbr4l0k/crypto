import { ATTRIBUTE_BY_KEY, ATTRIBUTES, verifyCredential } from "@me/protocol";
import { useState } from "react";
import { type Actor, FlowModal, nextPaint, useFlow } from "../flow";
import { errorText, useSession } from "../session";
import { haptic } from "../telegram";
import {
	AttrRow,
	Heading,
	PrimaryAction,
	SectionHead,
	useBackButton,
} from "../ui";

const ACTORS: [Actor, Actor] = [
	{ label: "Your phone", icon: "user", tone: "coral" },
	{ label: "Issuer", icon: "bank", tone: "ink" },
];

export function Issue({
	onDone,
	onClose,
}: {
	onDone: () => void;
	onClose: () => void;
}) {
	const { api, saveCredential } = useSession();
	const [ageOver18, setAgeOver18] = useState(false);
	const [busy, setBusy] = useState(false);
	const flow = useFlow(ACTORS, 5);
	useBackButton(busy ? null : onClose);

	const run = async () => {
		setBusy(true);
		try {
			const [res] = await Promise.all([
				api.issueCredential({ ageOver18 }),
				flow.step({
					from: "left",
					to: "right",
					payload: "Telegram sign-in",
					title: "Asking the issuer",
					detail:
						"Telegram vouches for who you are. The issuer reads your name, @handle, Premium status and language from it.",
				}),
			]);
			await flow.step({
				from: "right",
				title: "The issuer signs 7 details",
				detail:
					"One signature covers all seven at once, like a single seal over the whole page.",
			});
			await flow.step({
				from: "right",
				to: "left",
				payload: "Signed pass",
				title: "Your pass travels to you",
				detail: "The issuer sends it to your phone and keeps no copy of it.",
			});
			const checking = flow.step({
				from: "left",
				title: "Your phone checks the seal",
				detail:
					"Using only the issuer's public key, your phone confirms nobody changed a single detail on the way.",
			});
			await nextPaint();
			const t0 = performance.now();
			const ok = verifyCredential(res.issuer, res.credential);
			const ms = Math.round(performance.now() - t0);
			await checking;
			if (!ok)
				throw new Error(
					"The issuer's signature didn't check out, so the pass was thrown away.",
				);
			saveCredential(res.credential, res.issuer);
			await flow.done({
				from: "left",
				title: "Your pass is ready",
				detail: `Seal checked in ${ms} ms and saved on this phone. From now on, you choose what anyone else sees.`,
			});
			onDone();
		} catch (err) {
			flow.fail(errorText(err));
			setBusy(false);
		}
	};

	return (
		<section className="screen">
			<Heading light="New" bold="Pass" />

			<SectionHead title="What gets signed" />
			<ul className="rows">
				{ATTRIBUTES.filter((a) => a.key !== "age_over_18").map((a) => (
					<AttrRow key={a.key} spec={a} />
				))}
				<AttrRow
					spec={ATTRIBUTE_BY_KEY.age_over_18}
					sub="You say so; nobody checks it (demo)"
					right={
						<label className="switch">
							<input
								type="checkbox"
								checked={ageOver18}
								disabled={busy}
								onChange={(e) => {
									haptic.select();
									setAgeOver18(e.target.checked);
								}}
							/>
							<span />
						</label>
					}
				/>
			</ul>

			<p className="body-text">
				The issuer sees your Telegram profile once, now. After that the pass
				stays on this phone, and verifiers never get your Telegram ID.
			</p>

			<PrimaryAction text="Get my pass" busy={busy} onClick={run} />
			<FlowModal flow={flow} />
		</section>
	);
}
