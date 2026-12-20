import type { ReactNode } from "react";
// @vitest-environment happy-dom
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRecentWork } from "./use-recent-work";

const api = vi.hoisted(() => ({
	listReadings: vi.fn(),
	getReading: vi.fn(),
	pageDocuments: vi.fn(),
	listInterviews: vi.fn(),
	getApplication: vi.fn(),
}));

vi.mock("@/features/job-readings/client", () => ({
	jobReadings: { list: api.listReadings, get: api.getReading },
}));
vi.mock("@/libs/orpc/client", () => ({
	client: {
		documents: { page: api.pageDocuments },
		interviewPrep: { listMine: api.listInterviews },
		applications: { getById: api.getApplication },
	},
}));
vi.mock("@/features/career/shared", () => ({
	useCareerTime: () => ({ locale: "en-US", timeZone: "UTC" }),
}));

const reading = { id: "reading-1", status: "complete", saveStatus: "saved", blocks: {} };
const wrapper = ({ children }: { children: ReactNode }) => (
	<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
		{children}
	</QueryClientProvider>
);

beforeEach(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	api.listReadings.mockResolvedValue({ items: [{ id: "reading-1" }], total: 1, limit: 1, offset: 0 });
	api.getReading.mockResolvedValue(reading);
	api.pageDocuments.mockResolvedValue({ items: [{ id: "resume-1" }], total: 1 });
	api.listInterviews.mockResolvedValue([{ id: "interview-1" }]);
	api.getApplication.mockResolvedValue({});
});

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

it("loads bounded recent items with account-bound client context", async () => {
	const { result } = renderHook(() => useRecentWork("account-1"), { wrapper });

	await waitFor(() => expect(result.current.pending).toBe(false));
	expect(api.listReadings).toHaveBeenCalledWith(false, { limit: 1, offset: 0 });
	expect(api.getReading).toHaveBeenCalledWith("reading-1");
	expect(api.pageDocuments).toHaveBeenCalledWith(
		{ type: "resume", trashed: false, limit: 1, offset: 0 },
		{ context: { accountId: "account-1" } },
	);
	expect(api.listInterviews).toHaveBeenCalledWith({}, { context: { accountId: "account-1" } });
	expect(api.getApplication).not.toHaveBeenCalled();
	expect(result.current.reading?.id).toBe("reading-1");
	expect(result.current.resume?.id).toBe("resume-1");
	expect(result.current.interview?.id).toBe("interview-1");
});

it("loads next step only for a linked application id", async () => {
	api.getReading.mockResolvedValueOnce({ ...reading, application: { id: "application-1" } });
	api.getApplication.mockResolvedValueOnce({
		id: "application-1",
		status: "saved",
		closedReason: null,
		activity: [],
		appliedAt: "2026-12-01T00:00:00.000Z",
		followUpAt: null,
		followUpNote: null,
	});
	const { result } = renderHook(() => useRecentWork("account-1"), { wrapper });

	await waitFor(() => expect(result.current.next).not.toBeNull());
	expect(api.getApplication).toHaveBeenCalledWith({ id: "application-1" }, { context: { accountId: "account-1" } });
	expect(result.current.next?.title).toBe("Not applied yet");
	expect(result.current.stage).toBe("Saved");
});

it("keeps independent data when one collection fails and marks the failure", async () => {
	api.pageDocuments.mockRejectedValueOnce(new Error("temporary failure"));
	const { result } = renderHook(() => useRecentWork("account-1"), { wrapper });

	await waitFor(() => expect(result.current.failed).toBe(true));
	expect(result.current.reading?.id).toBe("reading-1");
	expect(result.current.interview?.id).toBe("interview-1");
	expect(result.current.resume).toBeNull();
	result.current.retry();
	await waitFor(() => expect(result.current.resume?.id).toBe("resume-1"));
	expect(api.getApplication).not.toHaveBeenCalled();
	expect(api.getReading).toHaveBeenCalledTimes(1);
	expect(api.listReadings).toHaveBeenCalledTimes(1);
	expect(result.current.failed).toBe(false);
});

it("does not expose a reading detail whose id differs from the selected account record", async () => {
	api.getReading.mockResolvedValueOnce({ ...reading, id: "another-account-reading" });
	const { result } = renderHook(() => useRecentWork("account-1"), { wrapper });

	await waitFor(() => expect(result.current.failed).toBe(true));
	expect(result.current.reading).toBeNull();
	// Failed detail query must not hold initial pending after completion.
	expect(result.current.pending).toBe(false);
});
