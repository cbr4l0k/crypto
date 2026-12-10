import miniappHtml from "../../miniapp/index.html";
import { createAppContext } from "./app";
import { createBotRunner } from "./bot/runner";
import { loadConfig } from "./env";

const config = loadConfig();
const ctx = createAppContext(config);

const botRunner = createBotRunner({
	config,
	db: ctx.db,
	telegram: ctx.telegram,
	onUpdate: (update) => ctx.botHandlers.handleUpdate(update),
	onBotUsername: (username) => ctx.setBotUsername(username),
});

const server = Bun.serve({
	port: config.port,
	hostname: config.hostname,
	routes: {
		"/": miniappHtml,
		"/api/*": (req, srv) => ctx.handleApiRequest(req, srv.requestIP(req)?.address ?? null),
	},
	development:
		config.nodeEnv === "development"
			? {
					hmr: true,
					console: true,
				}
			: false,
});

console.log(`[server] BBS Pass listening on ${server.url}`);
console.log(`[server] Issuer keyId=${ctx.issuer.keyId} fingerprint=${ctx.issuer.fingerprint}`);
if (config.devAuth) {
	console.log("[server] DEV_AUTH enabled (POST /api/dev/init-data active)");
}

void botRunner.start().catch((err) => {
	console.error("[bot] Failed to start:", err);
});

const shutdown = () => {
	botRunner.stop();
	server.stop();
	ctx.db.close();
	process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
