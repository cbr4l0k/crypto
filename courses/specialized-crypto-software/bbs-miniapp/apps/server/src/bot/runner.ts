import type { AppDatabase } from "../db";
import type { ServerConfig } from "../env";
import { BOT_COMMANDS } from "./handlers";
import type { TelegramClient, TgUpdate } from "./telegram";

const OFFSET_KEY = "telegram_update_offset";

export interface BotRunner {
	start(): Promise<void>;
	stop(): void;
}

export function createBotRunner(deps: {
	config: ServerConfig;
	db: AppDatabase;
	telegram: TelegramClient;
	onUpdate: (update: TgUpdate) => Promise<void>;
	onBotUsername: (username: string) => void;
}): BotRunner {
	const { config, db, telegram, onUpdate, onBotUsername } = deps;
	let running = false;
	let abortController: AbortController | null = null;

	async function registerMetadata(): Promise<void> {
		const me = await telegram.getMe();
		if (me.username) {
			onBotUsername(me.username);
		}
		await telegram.setMyCommands(BOT_COMMANDS);
		if (config.publicUrl) {
			await telegram.setChatMenuButton("BBS Pass", `${config.publicUrl}/`);
		}
	}

	async function pollLoop(): Promise<void> {
		let offset = Number(db.getKv(OFFSET_KEY) ?? "0");
		while (running) {
			abortController = new AbortController();
			try {
				const updates = await telegram.getUpdates(offset, 25, abortController.signal);
				for (const update of updates) {
					try {
						await onUpdate(update);
						offset = Math.max(offset, update.update_id + 1);
						db.setKv(OFFSET_KEY, String(offset));
					} catch (err) {
						console.error("[bot] Error handling update, will retry:", update.update_id, err);
						await Bun.sleep(2000);
						break;
					}
				}
			} catch (err) {
				if (!running) break;
				console.warn("[bot] Polling error, retrying in 2s:", err instanceof Error ? err.message : err);
				await Bun.sleep(2000);
			}
		}
	}

	return {
		async start() {
			if (config.botMode === "disabled") return;
			await registerMetadata();

			if (config.botMode === "webhook") {
				const webhookUrl = `${config.publicUrl}/api/telegram/webhook`;
				await telegram.setWebhook(webhookUrl, config.webhookSecret!);
				console.log(`[bot] Webhook registered at ${webhookUrl}`);
				return;
			}

			// Polling mode
			await telegram.deleteWebhook();
			running = true;
			console.log("[bot] Long-polling started");
			void pollLoop();
		},

		stop() {
			running = false;
			abortController?.abort();
		},
	};
}
