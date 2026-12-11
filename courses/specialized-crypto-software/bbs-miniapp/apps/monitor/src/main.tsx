/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { App, type Scheme } from "./App";
import { NowProvider } from "./live";

const STORE_KEY = "bbs-monitor-scheme";
const media = window.matchMedia("(prefers-color-scheme: dark)");
const systemScheme = (): Scheme => (media.matches ? "dark" : "light");

function readOverride(): Scheme | null {
	try {
		const v = localStorage.getItem(STORE_KEY);
		return v === "light" || v === "dark" ? v : null;
	} catch {
		return null;
	}
}

function Root() {
	const [override, setOverride] = useState<Scheme | null>(readOverride);
	const [system, setSystem] = useState<Scheme>(systemScheme);
	const scheme = override ?? system;

	useEffect(() => {
		const onChange = () => setSystem(systemScheme());
		media.addEventListener("change", onChange);
		return () => media.removeEventListener("change", onChange);
	}, []);

	useEffect(() => {
		document.documentElement.dataset.scheme = scheme;
	}, [scheme]);

	const toggle = () => {
		const next: Scheme = scheme === "dark" ? "light" : "dark";
		// Flipping back to the system choice clears the override.
		const value = next === system ? null : next;
		setOverride(value);
		try {
			if (value) localStorage.setItem(STORE_KEY, value);
			else localStorage.removeItem(STORE_KEY);
		} catch {
			/* storage unavailable: keep the choice for this visit only */
		}
	};

	return (
		<NowProvider>
			<App scheme={scheme} onToggleScheme={toggle} />
		</NowProvider>
	);
}

document.documentElement.dataset.scheme = readOverride() ?? systemScheme();

const root = document.getElementById("root");
if (root) {
	createRoot(root).render(
		<StrictMode>
			<Root />
		</StrictMode>,
	);
}
