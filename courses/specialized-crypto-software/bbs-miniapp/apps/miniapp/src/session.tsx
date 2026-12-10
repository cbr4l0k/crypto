import {
	type Credential,
	createApiClient,
	type DevInitDataRequest,
	type IssuerInfo,
	verifyCredential,
} from "@me/protocol";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { type HistoryEntry, store } from "./storage";
import { inTelegram, tg } from "./telegram";

export type ApiClient = ReturnType<typeof createApiClient>;

export interface Persona {
	id: string;
	label: string;
	blurb: string;
	user: DevInitDataRequest["user"];
}

/** Local dev personas. Tier is issuer-assigned (bot /grant), so everyone starts as `member`. */
export const PERSONAS: readonly Persona[] = [
	{
		id: "alice",
		label: "Alice",
		blurb: "Premium · English · @alice_speaks",
		user: {
			id: 700_001,
			first_name: "Alice",
			username: "alice_speaks",
			is_premium: true,
			language_code: "en",
		},
	},
	{
		id: "bob",
		label: "Bob",
		blurb: "Regular member · Español · @bob_member",
		user: {
			id: 700_002,
			first_name: "Bob",
			username: "bob_member",
			is_premium: false,
			language_code: "es",
		},
	},
	{
		id: "zoe",
		label: "Zoë",
		blurb: "No @handle · Deutsch · unicode name",
		user: {
			id: 700_003,
			first_name: "Zoë",
			is_premium: false,
			language_code: "de",
		},
	},
];

export type CredentialState =
	| "none"
	| "checking"
	| "valid"
	| "invalid"
	| "stale-key";

interface Session {
	api: ApiClient;
	issuer: IssuerInfo | null;
	issuerError: string | null;
	/** "telegram" = signed initData, "dev" = minted locally, "anonymous" = can still present & verify offline. */
	mode: "telegram" | "dev" | "anonymous";
	canAuth: boolean;
	holderName: string | null;
	persona: Persona | null;
	choosePersona: (id: string | null) => Promise<void>;
	credential: Credential | null;
	credentialState: CredentialState;
	saveCredential: (cred: Credential, issuer: IssuerInfo) => void;
	clearCredential: () => void;
	history: HistoryEntry[];
	addHistory: (entry: HistoryEntry) => void;
	clearHistory: () => void;
}

const SessionCtx = createContext<Session | null>(null);

export function useSession(): Session {
	const s = useContext(SessionCtx);
	if (!s) throw new Error("useSession outside <SessionProvider>");
	return s;
}

export function SessionProvider({ children }: { children: ReactNode }) {
	const initData = useRef<string | null>(
		inTelegram ? (tg?.initData ?? null) : null,
	);
	const api = useMemo(
		() => createApiClient({ getInitData: () => initData.current }),
		[],
	);

	const [issuer, setIssuer] = useState<IssuerInfo | null>(() => store.issuer());
	const [issuerError, setIssuerError] = useState<string | null>(null);
	const [persona, setPersona] = useState<Persona | null>(null);
	const [devReady, setDevReady] = useState(false);

	const holderKey = inTelegram
		? String(tg?.initDataUnsafe.user?.id ?? "tg")
		: (persona?.id ?? "browser");
	const [credential, setCredential] = useState<Credential | null>(() =>
		store.credential(holderKey),
	);
	const [credentialState, setCredentialState] =
		useState<CredentialState>("none");
	const [history, setHistory] = useState<HistoryEntry[]>(() =>
		store.history(holderKey),
	);

	// Issuer info: fetch live, fall back to cached copy for offline verification.
	useEffect(() => {
		api
			.getIssuer()
			.then((info) => {
				setIssuer(info);
				store.setIssuer(info);
				setIssuerError(null);
			})
			.catch((err: unknown) => {
				setIssuerError(
					err instanceof Error ? err.message : "Issuer unreachable",
				);
			});
	}, [api]);

	const choosePersona = useCallback(
		async (id: string | null) => {
			const next = PERSONAS.find((p) => p.id === id) ?? null;
			if (!next) {
				initData.current = null;
				setPersona(null);
				setDevReady(false);
				store.setPersona(null);
				return;
			}
			const { initData: minted } = await api.mintDevInitData({
				user: next.user,
			});
			initData.current = minted;
			store.setPersona(next.id);
			setPersona(next);
			setDevReady(true);
		},
		[api],
	);

	// Restore the last dev persona once we know the server allows dev auth.
	useEffect(() => {
		if (inTelegram || !issuer?.devAuthEnabled || persona) return;
		const saved = store.persona();
		void choosePersona(saved ?? PERSONAS[0]!.id).catch(() => undefined);
	}, [issuer?.devAuthEnabled, persona, choosePersona]);

	useEffect(() => {
		setCredential(store.credential(holderKey));
		setHistory(store.history(holderKey));
	}, [holderKey]);

	// Re-verify the issuer signature on-device whenever credential or issuer key changes.
	useEffect(() => {
		if (!credential) return setCredentialState("none");
		if (!issuer) return setCredentialState("checking");
		if (credential.keyId !== issuer.keyId)
			return setCredentialState("stale-key");
		setCredentialState("checking");
		const t = setTimeout(
			() =>
				setCredentialState(
					verifyCredential(issuer, credential) ? "valid" : "invalid",
				),
			30,
		);
		return () => clearTimeout(t);
	}, [credential, issuer]);

	const saveCredential = useCallback(
		(cred: Credential, info: IssuerInfo) => {
			store.setCredential(holderKey, cred);
			store.setIssuer(info);
			setIssuer(info);
			setCredential(cred);
		},
		[holderKey],
	);

	const addHistory = useCallback(
		(entry: HistoryEntry) => {
			setHistory((prev) => {
				const next = [entry, ...prev];
				store.setHistory(holderKey, next);
				return next;
			});
		},
		[holderKey],
	);

	const clearHistory = useCallback(() => {
		store.setHistory(holderKey, []);
		setHistory([]);
	}, [holderKey]);

	const clearCredential = useCallback(() => {
		store.setCredential(holderKey, null);
		setCredential(null);
	}, [holderKey]);

	const mode = inTelegram ? "telegram" : devReady ? "dev" : "anonymous";
	const holderName = inTelegram
		? (tg?.initDataUnsafe.user?.first_name ?? null)
		: (persona?.user.first_name ?? null);

	const value: Session = {
		api,
		issuer,
		issuerError,
		mode,
		canAuth: mode !== "anonymous",
		holderName,
		persona,
		choosePersona,
		credential,
		credentialState,
		saveCredential,
		clearCredential,
		history,
		addHistory,
		clearHistory,
	};
	return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export function errorText(err: unknown): string {
	if (err && typeof err === "object" && "code" in err && "message" in err) {
		return `${String(err.message)} (${String(err.code)})`;
	}
	return err instanceof Error ? err.message : String(err);
}
