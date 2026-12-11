import {
	fetchMonitorSnapshot,
	MONITOR_ROUTES,
	MONITOR_SSE_EVENTS,
	type MonitorEvent,
	type MonitorLiveTick,
	type MonitorRange,
	type MonitorSnapshot,
} from "@me/protocol/monitor";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useReducer,
	useRef,
	useState,
} from "react";

export type LinkStatus = "connecting" | "live" | "reconnecting";

const FEED_CAP = 150;
const REFRESH_EVERY_MS = 60_000;
/** After a burst of events, refetch the snapshot so totals and buckets catch up. */
const SETTLE_MS = 1_500;

export interface MonitorState {
	snapshot: MonitorSnapshot | null;
	events: MonitorEvent[];
	status: LinkStatus;
	viewers: number;
	pending: number;
	error: string | null;
}

type Action =
	| { type: "reset" }
	| { type: "snapshot"; snapshot: MonitorSnapshot }
	| { type: "events"; events: MonitorEvent[] }
	| { type: "tick"; tick: MonitorLiveTick }
	| { type: "status"; status: LinkStatus; error?: string | null };

const initial: MonitorState = {
	snapshot: null,
	events: [],
	status: "connecting",
	viewers: 0,
	pending: 0,
	error: null,
};

/** Union by id, newest first, capped. */
function merge(a: MonitorEvent[], b: MonitorEvent[]): MonitorEvent[] {
	const byId = new Map<number, MonitorEvent>();
	for (const e of a) byId.set(e.id, e);
	for (const e of b) byId.set(e.id, e);
	return [...byId.values()].sort((x, y) => y.id - x.id).slice(0, FEED_CAP);
}

function reduce(state: MonitorState, action: Action): MonitorState {
	switch (action.type) {
		case "reset":
			return { ...initial, status: "connecting" };
		case "snapshot":
			if (
				state.snapshot &&
				state.snapshot.range === action.snapshot.range &&
				state.snapshot.generatedAt > action.snapshot.generatedAt
			)
				return state;
			return {
				...state,
				snapshot: action.snapshot,
				events: merge(state.events, action.snapshot.recent),
				viewers: action.snapshot.live.viewers,
				pending: action.snapshot.totals.pending,
				error: null,
			};
		case "events":
			return { ...state, events: merge(state.events, action.events) };
		case "tick":
			return {
				...state,
				viewers: action.tick.viewers,
				pending: action.tick.pending,
			};
		case "status":
			return {
				...state,
				status: action.status,
				error: action.error === undefined ? state.error : action.error,
			};
	}
}

function parse<T>(raw: string): T | null {
	try {
		return JSON.parse(raw) as T;
	} catch {
		return null;
	}
}

/**
 * Snapshot first, then the SSE stream from its cursor. Reconnects with bounded
 * backoff, resyncs on request, and refreshes aggregates while events flow.
 */
export function useMonitor(range: MonitorRange): MonitorState {
	const [state, dispatch] = useReducer(reduce, initial);
	const pendingRef = useRef(0);

	useEffect(() => {
		let disposed = false;
		let es: EventSource | null = null;
		let retryTimer: ReturnType<typeof setTimeout> | undefined;
		let settleTimer: ReturnType<typeof setTimeout> | undefined;
		let attempt = 0;
		let cursor = 0;
		const abort = new AbortController();

		dispatch({ type: "reset" });

		const refresh = async (): Promise<MonitorSnapshot | null> => {
			try {
				const snap = await fetchMonitorSnapshot(range, "", abort.signal);
				if (disposed) return null;
				pendingRef.current = snap.totals.pending;
				dispatch({ type: "snapshot", snapshot: snap });
				return snap;
			} catch (err) {
				if (disposed) return null;
				dispatch({
					type: "status",
					status: "reconnecting",
					error: err instanceof Error ? err.message : "Snapshot failed",
				});
				return null;
			}
		};

		const settle = () => {
			clearTimeout(settleTimer);
			settleTimer = setTimeout(() => void refresh(), SETTLE_MS);
		};

		const retry = () => {
			es?.close();
			es = null;
			if (disposed) return;
			dispatch({ type: "status", status: "reconnecting" });
			const delay =
				Math.min(30_000, 1_000 * 2 ** attempt) + Math.random() * 500;
			attempt++;
			clearTimeout(retryTimer);
			retryTimer = setTimeout(() => void connect(), delay);
		};

		const connect = async () => {
			const snap = await refresh();
			if (disposed) return;
			if (!snap) return retry();
			cursor = Math.max(cursor, snap.cursor);

			const source = new EventSource(
				`${MONITOR_ROUTES.stream}?after=${cursor}`,
			);
			es = source;

			source.onopen = () => {
				attempt = 0;
				dispatch({ type: "status", status: "live", error: null });
			};

			source.addEventListener(MONITOR_SSE_EVENTS.event, (msg) => {
				const ev = parse<MonitorEvent>((msg as MessageEvent<string>).data);
				if (!ev) return;
				cursor = Math.max(cursor, ev.id);
				dispatch({ type: "events", events: [ev] });
				settle();
			});

			source.addEventListener(MONITOR_SSE_EVENTS.live, (msg) => {
				const tick = parse<MonitorLiveTick>((msg as MessageEvent<string>).data);
				if (!tick) return;
				dispatch({ type: "tick", tick });
				if (tick.pending !== pendingRef.current) settle();
			});

			source.addEventListener(MONITOR_SSE_EVENTS.resync, () => {
				source.close();
				cursor = 0;
				void connect();
			});

			source.onerror = () => {
				if (source.readyState === EventSource.CLOSED) retry();
				else dispatch({ type: "status", status: "reconnecting" });
			};
		};

		void connect();
		const every = setInterval(() => void refresh(), REFRESH_EVERY_MS);

		return () => {
			disposed = true;
			abort.abort();
			es?.close();
			clearTimeout(retryTimer);
			clearTimeout(settleTimer);
			clearInterval(every);
		};
	}, [range]);

	return state;
}

/* ───────── one shared clock ───────── */

const NowContext = createContext(Date.now());

/** Ticks once a second; only components that call useNow re-render. */
export function NowProvider({ children }: { children: ReactNode }) {
	const [now, setNow] = useState(Date.now());
	useEffect(() => {
		const t = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(t);
	}, []);
	return <NowContext.Provider value={now}>{children}</NowContext.Provider>;
}

export const useNow = () => useContext(NowContext);
