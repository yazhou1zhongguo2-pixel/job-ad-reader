// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { JobBoardLinkPanel } from "./panel";

const mocks = vi.hoisted(() => ({ update: vi.fn(), addNote: vi.fn(), accountId: "user-1" }));
vi.mock("@/libs/orpc/client", () => ({ client: { applications: { update: mocks.update, addNote: mocks.addNote } } }));
vi.mock("@/libs/auth/account-scope", () => ({ getAccountId: () => mocks.accountId }));

const application = { id: "owned-app", company: "未核实公司", role: "招聘启事解读", status: "saved" };
afterEach(() => {
	cleanup();
	vi.clearAllMocks();
	mocks.accountId = "user-1";
});

it("updates the existing associated application and opens its board without creating another", async () => {
	mocks.update.mockResolvedValue({ ...application, company: "Northwind", role: "Analyst", status: "interview" });
	render(<JobBoardLinkPanel accountId="user-1" application={application} />);
	expect(screen.getByText("已在求职看板")).toBeTruthy();
	expect(screen.getByText(/未核实公司 · 招聘启事解读 · 已收藏/)).toBeTruthy();
	fireEvent.change(screen.getByLabelText("公司"), { target: { value: "Northwind" } });
	fireEvent.change(screen.getByLabelText("职位"), { target: { value: "Analyst" } });
	fireEvent.change(screen.getByLabelText("当前阶段"), { target: { value: "interview" } });
	fireEvent.click(screen.getByRole("button", { name: "保存岗位信息和阶段" }));
	await waitFor(() =>
		expect(mocks.update).toHaveBeenCalledWith(
			{ id: "owned-app", company: "Northwind", role: "Analyst", status: "interview" },
			{ context: { accountId: "user-1", bound: true } },
		),
	);
	expect(screen.getByRole("link", { name: "打开求职看板" }).getAttribute("href")).toBe(
		"/dashboard/applications/owned-app",
	);
});

it("stores next-step text and date on the same application and keeps draft on failure", async () => {
	mocks.addNote.mockRejectedValueOnce(new Error("private server detail"));
	render(<JobBoardLinkPanel accountId="user-1" application={application} />);
	fireEvent.change(screen.getByLabelText("下一步待办"), { target: { value: "确认工作时间" } });
	fireEvent.change(screen.getByLabelText("日期（选填）"), { target: { value: "2026-11-20" } });
	fireEvent.click(screen.getByRole("button", { name: "保存下一步" }));
	await waitFor(() =>
		expect(mocks.addNote).toHaveBeenCalledWith(
			{ id: "owned-app", text: "确认工作时间", date: "2026-11-20" },
			{ context: { accountId: "user-1", bound: true } },
		),
	);
	expect(await screen.findByRole("alert")).toHaveTextContent("待办保存失败，输入仍保留。请重试。");
	expect(screen.getByLabelText("下一步待办")).toHaveValue("确认工作时间");
	expect(screen.getByLabelText("日期（选填）")).toHaveValue("2026-11-20");
	expect(screen.queryByText("private server detail")).toBeNull();
});

it("does not call owner-protected APIs when account is missing", async () => {
	mocks.update.mockClear();
	render(<JobBoardLinkPanel accountId={null} application={application} />);
	fireEvent.click(screen.getByRole("button", { name: "保存岗位信息和阶段" }));
	await screen.findByRole("alert");
	expect(mocks.update).not.toHaveBeenCalled();
});
