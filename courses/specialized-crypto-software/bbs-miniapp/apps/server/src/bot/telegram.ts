export interface TgUser {
	id: number;
	is_bot?: boolean;
	first_name: string;
	last_name?: string;
	username?: string;
	language_code?: string;
	is_premium?: boolean;
}

export interface TgMessage {
	message_id: number;
	from?: TgUser;
	chat: { id: number; type: string };
	text?: string;
}

export interface TgCallbackQuery {
	id: string;
	from: TgUser;
	message?: TgMessage;
	data?: string;
}

export interface TgUpdate {
	update_id: number;
	message?: TgMessage;
	callback_query?: TgCallbackQuery;
}

export interface InlineKeyboardButton {
	text: string;
	callback_data?: string;
	url?: string;
	web_app?: { url: string };
}

export interface BotCommand {
	command: string;
	description: string;
}

export interface TelegramClient {
	getMe(): Promise<TgUser>;
	setMyCommands(commands: BotCommand[]): Promise<void>;
	setChatMenuButton(text: string, webAppUrl: string): Promise<void>;
	sendMessage(params: {
		chatId: number;
		text: string;
		parseMode?: "HTML" | "MarkdownV2";
		inlineKeyboard?: InlineKeyboardButton[][];
	}): Promise<void>;
	answerCallbackQuery(callbackQueryId: string, text?: string): Promise<void>;
	getUpdates(offset: number, timeoutSeconds?: number, signal?: AbortSignal): Promise<TgUpdate[]>;
	setWebhook(url: string, secretToken: string): Promise<void>;
	deleteWebhook(): Promise<void>;
}

interface TgApiResponse<T> {
	ok: boolean;
	result?: T;
	description?: string;
	error_code?: number;
}

export class TelegramApiError extends Error {
	readonly statusCode: number;
	constructor(statusCode: number, message: string) {
		super(message);
		this.name = "TelegramApiError";
		this.statusCode = statusCode;
	}
}

export function createTelegramClient(token: string, fetchImpl: typeof fetch = fetch): TelegramClient {
	const base = `https://api.telegram.org/bot${token}`;

	async function call<T>(
		method: string,
		body?: Record<string, unknown>,
		signal?: AbortSignal,
	): Promise<T> {
		const res = await fetchImpl(`${base}/${method}`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: body ? JSON.stringify(body) : "{}",
			signal,
		});
		const json = (await res.json()) as TgApiResponse<T>;
		if (!res.ok || !json.ok || json.result === undefined) {
			throw new TelegramApiError(
				json.error_code ?? res.status,
				json.description ?? `Telegram API ${method} failed`,
			);
		}
		return json.result;
	}

	return {
		getMe() {
			return call<TgUser>("getMe");
		},
		async setMyCommands(commands) {
			await call<boolean>("setMyCommands", { commands });
		},
		async setChatMenuButton(text, webAppUrl) {
			await call<boolean>("setChatMenuButton", {
				menu_button: {
					type: "web_app",
					text,
					web_app: { url: webAppUrl },
				},
			});
		},
		async sendMessage({ chatId, text, parseMode, inlineKeyboard }) {
			await call("sendMessage", {
				chat_id: chatId,
				text,
				...(parseMode ? { parse_mode: parseMode } : {}),
				...(inlineKeyboard
					? { reply_markup: { inline_keyboard: inlineKeyboard } }
					: {}),
			});
		},
		async answerCallbackQuery(callbackQueryId, text) {
			await call<boolean>("answerCallbackQuery", {
				callback_query_id: callbackQueryId,
				...(text ? { text } : {}),
			});
		},
		getUpdates(offset, timeoutSeconds = 25, signal) {
			return call<TgUpdate[]>(
				"getUpdates",
				{
					offset,
					timeout: timeoutSeconds,
					allowed_updates: ["message", "callback_query"],
				},
				signal,
			);
		},
		async setWebhook(url, secretToken) {
			await call<boolean>("setWebhook", {
				url,
				secret_token: secretToken,
				allowed_updates: ["message", "callback_query"],
			});
		},
		async deleteWebhook() {
			await call<boolean>("deleteWebhook", { drop_pending_updates: false });
		},
	};
}
