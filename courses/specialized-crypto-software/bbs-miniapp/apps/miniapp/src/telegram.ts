/// <reference lib="dom" />
/// <reference lib="dom.iterable" />

/**
 * Minimal, strictly-typed surface of `window.Telegram.WebApp` that BBS Pass uses.
 * Every call is guarded so the app also runs in a plain browser (dev mode).
 */

type HapticImpact = "light" | "medium" | "heavy" | "rigid" | "soft";
type HapticNotice = "error" | "success" | "warning";

interface ThemeParams {
	bg_color?: string;
	text_color?: string;
	hint_color?: string;
	link_color?: string;
	button_color?: string;
	button_text_color?: string;
	secondary_bg_color?: string;
}

interface BottomButton {
	setParams(params: {
		text?: string;
		color?: string;
		text_color?: string;
		is_active?: boolean;
		is_visible?: boolean;
	}): BottomButton;
	onClick(cb: () => void): BottomButton;
	offClick(cb: () => void): BottomButton;
	showProgress(leaveActive?: boolean): BottomButton;
	hideProgress(): BottomButton;
}

interface BiometricManager {
	isInited: boolean;
	isBiometricAvailable: boolean;
	isAccessRequested: boolean;
	isAccessGranted: boolean;
	init(cb?: () => void): BiometricManager;
	requestAccess(
		params: { reason?: string },
		cb?: (granted: boolean) => void,
	): BiometricManager;
	authenticate(
		params: { reason?: string },
		cb?: (ok: boolean) => void,
	): BiometricManager;
}

export interface TelegramWebApp {
	initData: string;
	initDataUnsafe: {
		start_param?: string;
		user?: {
			id: number;
			first_name: string;
			username?: string;
			is_premium?: boolean;
		};
	};
	version: string;
	platform: string;
	colorScheme: "light" | "dark";
	themeParams: ThemeParams;
	isVersionAtLeast(version: string): boolean;
	ready(): void;
	expand(): void;
	onEvent(event: "themeChanged", cb: () => void): void;
	offEvent(event: "themeChanged", cb: () => void): void;
	openTelegramLink(url: string): void;
	openLink(url: string): void;
	showScanQrPopup(
		params: { text?: string },
		cb?: (text: string) => boolean | undefined,
	): void;
	closeScanQrPopup(): void;
	MainButton: BottomButton;
	BackButton: {
		show(): void;
		hide(): void;
		onClick(cb: () => void): void;
		offClick(cb: () => void): void;
	};
	HapticFeedback: {
		impactOccurred(style: HapticImpact): void;
		notificationOccurred(type: HapticNotice): void;
		selectionChanged(): void;
	};
	BiometricManager?: BiometricManager;
}

declare global {
	interface Window {
		Telegram?: { WebApp?: TelegramWebApp };
	}
}

export const tg: TelegramWebApp | null = window.Telegram?.WebApp ?? null;

/** True only when actually launched by a Telegram client (signed initData present). */
export const inTelegram = Boolean(tg?.initData);

const atLeast = (v: string) => inTelegram && Boolean(tg?.isVersionAtLeast(v));

export const caps = {
	haptics: atLeast("6.1"),
	backButton: atLeast("6.1"),
	scanQr: atLeast("6.4"),
	biometric: atLeast("7.2") && Boolean(tg?.BiometricManager),
};

export const haptic = {
	tap(style: HapticImpact = "light") {
		if (caps.haptics) tg?.HapticFeedback.impactOccurred(style);
	},
	select() {
		if (caps.haptics) tg?.HapticFeedback.selectionChanged();
	},
	success() {
		if (caps.haptics) tg?.HapticFeedback.notificationOccurred("success");
	},
	error() {
		if (caps.haptics) tg?.HapticFeedback.notificationOccurred("error");
	},
	warn() {
		if (caps.haptics) tg?.HapticFeedback.notificationOccurred("warning");
	},
};

/** Mirrors Telegram's color scheme onto <html data-scheme>, falling back to the OS preference. */
export function syncColorScheme(): () => void {
	const root = document.documentElement;
	const media = window.matchMedia("(prefers-color-scheme: dark)");
	const apply = () => {
		root.dataset.scheme =
			inTelegram && tg ? tg.colorScheme : media.matches ? "dark" : "light";
		root.dataset.tg = inTelegram ? "1" : "0";
	};
	apply();
	if (inTelegram && tg) {
		tg.onEvent("themeChanged", apply);
		return () => tg.offEvent("themeChanged", apply);
	}
	media.addEventListener("change", apply);
	return () => media.removeEventListener("change", apply);
}

export function bootTelegram() {
	if (!tg) return;
	tg.ready();
	tg.expand();
}

/** Opens the native QR scanner; resolves with the first non-empty scan or null if unsupported. */
export function scanQrNative(
	text: string,
	accept: (raw: string) => boolean,
): boolean {
	if (!caps.scanQr || !tg) return false;
	tg.showScanQrPopup({ text }, (raw) => {
		const done = accept(raw);
		if (done) haptic.success();
		else haptic.error();
		return done;
	});
	return true;
}

/**
 * Optional biometric gate. Resolves true when no biometrics are available
 * (gate is best-effort) or the user authenticated successfully.
 */
export async function biometricGate(reason: string): Promise<boolean> {
	const bm = tg?.BiometricManager;
	if (!caps.biometric || !bm) return true;
	if (!bm.isInited)
		await new Promise<void>((resolve) => bm.init(() => resolve()));
	if (!bm.isBiometricAvailable) return true;
	if (!bm.isAccessGranted) {
		const granted = await new Promise<boolean>((resolve) =>
			bm.requestAccess({ reason }, resolve),
		);
		if (!granted) return true; // user declined biometrics entirely: fall back to tap consent
	}
	return new Promise<boolean>((resolve) =>
		bm.authenticate({ reason }, resolve),
	);
}

export async function biometricAvailable(): Promise<boolean> {
	const bm = tg?.BiometricManager;
	if (!caps.biometric || !bm) return false;
	if (!bm.isInited)
		await new Promise<void>((resolve) => bm.init(() => resolve()));
	return bm.isBiometricAvailable;
}

export function shareLink(url: string, text: string) {
	const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
	if (inTelegram && tg) tg.openTelegramLink(share);
	else window.open(share, "_blank", "noopener");
}
