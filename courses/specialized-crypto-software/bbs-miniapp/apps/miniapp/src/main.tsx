/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { SessionProvider } from "./session";
import { bootTelegram, syncColorScheme } from "./telegram";

bootTelegram();
syncColorScheme();

const root = document.getElementById("root");
if (root) {
	createRoot(root).render(
		<SessionProvider>
			<App />
		</SessionProvider>,
	);
}
