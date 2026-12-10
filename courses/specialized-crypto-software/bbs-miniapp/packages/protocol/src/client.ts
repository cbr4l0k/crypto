import {
	API_ROUTES,
	type ApiErrorBody,
	type CreateChallengeRequest,
	type CreateChallengeResponse,
	type DevInitDataRequest,
	type DevInitDataResponse,
	type ErrorCode,
	type GetChallengeResponse,
	type IssueCredentialRequest,
	type IssueCredentialResponse,
	type IssuerInfo,
	type Presentation,
	type SubmitPresentationResponse,
} from "./api";

export class ProtocolApiError extends Error {
	readonly status: number;
	readonly code: ErrorCode;

	constructor(status: number, code: ErrorCode, message: string) {
		super(message);
		this.name = "ProtocolApiError";
		this.status = status;
		this.code = code;
	}
}

export interface ApiClientOptions {
	baseUrl?: string;
	getInitData?: () => string | null;
	fetchImpl?: typeof fetch;
}

export function createApiClient(options: ApiClientOptions = {}) {
	const baseUrl = (options.baseUrl ?? "").replace(/\/$/, "");
	const fetchFn = options.fetchImpl ?? fetch;

	async function request<T>(
		path: string,
		init: RequestInit & { auth?: boolean } = {},
	): Promise<T> {
		const { auth = false, headers: rawHeaders, ...rest } = init;
		const headers = new Headers(rawHeaders);
		if (rest.body !== undefined && !headers.has("Content-Type")) {
			headers.set("Content-Type", "application/json");
		}
		if (auth) {
			const initData = options.getInitData?.();
			if (initData) {
				headers.set("Authorization", `tma ${initData}`);
			}
		}
		const res = await fetchFn(`${baseUrl}${path}`, { ...rest, headers });
		if (!res.ok) {
			let code: ErrorCode = "INTERNAL_ERROR";
			let message = `HTTP ${res.status}`;
			try {
				const body = (await res.json()) as Partial<ApiErrorBody>;
				if (body.error?.code) code = body.error.code;
				if (body.error?.message) message = body.error.message;
			} catch {
				// ignore non-JSON error bodies
			}
			throw new ProtocolApiError(res.status, code, message);
		}
		return (await res.json()) as T;
	}

	return {
		getIssuer(): Promise<IssuerInfo> {
			return request<IssuerInfo>(API_ROUTES.issuer, { method: "GET" });
		},

		issueCredential(body: IssueCredentialRequest): Promise<IssueCredentialResponse> {
			return request<IssueCredentialResponse>(API_ROUTES.credentials, {
				method: "POST",
				auth: true,
				body: JSON.stringify(body),
			});
		},

		createChallenge(body: CreateChallengeRequest): Promise<CreateChallengeResponse> {
			return request<CreateChallengeResponse>(API_ROUTES.challenges, {
				method: "POST",
				auth: true,
				body: JSON.stringify(body),
			});
		},

		getChallenge(id: string, includeAuth = false): Promise<GetChallengeResponse> {
			return request<GetChallengeResponse>(API_ROUTES.challengeById(id), {
				method: "GET",
				auth: includeAuth,
			});
		},

		/**
		 * Intentionally sends NO Authorization header so the holder stays anonymous.
		 */
		submitPresentation(
			challengeId: string,
			presentation: Presentation,
		): Promise<SubmitPresentationResponse> {
			return request<SubmitPresentationResponse>(API_ROUTES.challengePresentations(challengeId), {
				method: "POST",
				auth: false,
				body: JSON.stringify(presentation),
			});
		},

		mintDevInitData(body: DevInitDataRequest): Promise<DevInitDataResponse> {
			return request<DevInitDataResponse>(API_ROUTES.devInitData, {
				method: "POST",
				auth: false,
				body: JSON.stringify(body),
			});
		},
	};
}
