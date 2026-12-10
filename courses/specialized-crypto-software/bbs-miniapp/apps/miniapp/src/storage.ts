import type { Credential, IssuerInfo, PolicyId } from "@me/protocol";

export interface HistoryEntry {
	at: string;
	verifier: string;
	policyId: PolicyId;
	shown: number;
	mode: "online" | "offline";
}

/**
 * Device-local persistence. The credential (signature + all attribute values)
 * never goes back to the server: it lives only in this browser's localStorage.
 */

const PREFIX = "bbs-pass/v1";

function read<T>(key: string): T | null {
	try {
		const raw = localStorage.getItem(`${PREFIX}/${key}`);
		return raw ? (JSON.parse(raw) as T) : null;
	} catch {
		return null;
	}
}

function write(key: string, value: unknown) {
	try {
		if (value === null) localStorage.removeItem(`${PREFIX}/${key}`);
		else localStorage.setItem(`${PREFIX}/${key}`, JSON.stringify(value));
	} catch {
		// storage unavailable (private mode): app still works for this session
	}
}

export const store = {
	credential: (holder: string) => read<Credential>(`cred/${holder}`),
	setCredential: (holder: string, cred: Credential | null) =>
		write(`cred/${holder}`, cred),

	history: (holder: string) => read<HistoryEntry[]>(`history/${holder}`) ?? [],
	setHistory: (holder: string, list: HistoryEntry[]) =>
		write(`history/${holder}`, list.slice(0, 30)),

	issuer: () => read<IssuerInfo>("issuer"),
	setIssuer: (info: IssuerInfo) => write("issuer", info),

	persona: () => read<string>("dev-persona"),
	setPersona: (id: string | null) => write("dev-persona", id),

	/** Offline verifier replay guard: challenge id -> expiry (ms). */
	isConsumed(challengeId: string): boolean {
		return Boolean(read<Record<string, number>>("consumed")?.[challengeId]);
	},
	markConsumed(challengeId: string, expiresAtMs: number) {
		const now = Date.now();
		const map = read<Record<string, number>>("consumed") ?? {};
		for (const [id, exp] of Object.entries(map))
			if (exp < now - 86_400_000) delete map[id];
		map[challengeId] = expiresAtMs;
		write("consumed", map);
	},
};
