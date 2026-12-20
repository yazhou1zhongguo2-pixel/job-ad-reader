export type Profile = { major: string; certificates: string[]; skills: string[]; experience: string };
export type BlockItem = { title: string; detail: string; quote?: string; source?: string; state?: string };
export type Reading = {
	id: string | null;
	status: "complete" | "limited";
	blocks: Record<"terms" | "conditions" | "gaps" | "preparation" | "risks", BlockItem[]>;
	saveStatus: "saved" | "failed";
	retryToken?: string | undefined;
	posting?: string;
	profile?: Profile;
	createdAt?: string;
	application?: { id: string; company: string; role: string; status: string };
};
export type Destination = {
	available: boolean;
	destination: string;
	label: string;
	provider: string;
	model: string;
	host: string;
};
export class JobReadingError extends Error {
	constructor(
		message: string,
		public status: number,
	) {
		super(message);
	}
}
export type RecordItem = { id: string; createdAt: string; status: string; posting: string };
export type RecordPage = { items: RecordItem[]; total: number; limit: number; offset: number };

const base = "/api/openapi/job-readings";
async function request<T>(path: string, init?: RequestInit): Promise<T> {
	let response: Response;
	try {
		response = await fetch(`${base}${path}`, {
			credentials: "same-origin",
			...init,
			headers: { "Content-Type": "application/json", ...init?.headers },
		});
	} catch {
		throw new Error("网络连接失败，请检查网络后重试。");
	}
	if (!response.ok) {
		if (response.status === 401) throw new JobReadingError("登录已失效，请登录后继续。", 401);
		if (response.status === 403) throw new JobReadingError("当前账号无权执行此操作。", 403);
		if (response.status === 409) throw new JobReadingError("服务配置已变化，请重新预览发送内容后再试。", 409);
		if (response.status === 429) throw new JobReadingError("请求过于频繁，请稍后再试。", 429);
		// Pass through only known, user-safe API messages. Never surface arbitrary server errors,
		// which may contain provider details or credentials.
		if (response.status === 400) {
			try {
				const body: unknown = await response.json();
				if (
					typeof body === "object" &&
					body !== null &&
					"message" in body &&
					body.message === "AI暂不可用，请稍后重试。"
				) {
					throw new JobReadingError("当前 AI 服务暂不可用，请检查服务配置后重试。", 400);
				}
			} catch (cause) {
				if (cause instanceof JobReadingError) throw cause;
			}
		}
		throw new JobReadingError(`请求未完成（${response.status}），请稍后重试。`, response.status);
	}
	const text = await response.text();
	return text ? (JSON.parse(text) as T) : (undefined as T);
}
const post = (body?: unknown): RequestInit => ({
	method: "POST",
	...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
export const jobReadings = {
	destination: () => request<Destination>("/destination"),
	analyze: (posting: string, profile: Profile, destination: string) =>
		request<Reading>("/analyze", post({ posting, profile, consent: true, destination })),
	retrySave: (retryToken: string) => request<{ id: string }>("/retry-save", post({ retryToken })),
	list: (trash = false, page?: { limit: number; offset: number }) => {
		const params = new URLSearchParams();
		if (page) {
			params.set("limit", String(page.limit));
			params.set("offset", String(page.offset));
		}
		const suffix = params.size ? `?${params.toString()}` : "";
		return request<RecordPage>(`${trash ? "/trash" : ""}${suffix}`);
	},
	get: (id: string) => request<Reading>(`/${encodeURIComponent(id)}`),
	trash: (id: string) => request<void>(`/${encodeURIComponent(id)}/trash`, post()),
	restore: (id: string) => request<void>(`/${encodeURIComponent(id)}/restore`, post()),
	remove: (id: string) => request<void>(`/${encodeURIComponent(id)}/trash`, { method: "DELETE" }),
	followUp: (id: string, question: string, destination: string) =>
		request<{ answer: string }>(`/${encodeURIComponent(id)}/follow-up`, post({ question, destination })),
};
