// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { ProductFeedbackPanel } from "./panel";

const api = vi.hoisted(() => ({ submit: vi.fn() }));
vi.mock("@/libs/orpc/client", () => ({ client: { productFeedback: api } }));

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

it("submits only selected usage feedback and confirms success only after persistence response", async () => {
	api.submit.mockResolvedValue({ id: "feedback-1", createdAt: new Date() });
	render(<ProductFeedbackPanel accountId="account-1" />);
	fireEvent.click(screen.getByRole("radio", { name: "部分看得懂" }));
	fireEvent.click(screen.getByRole("checkbox", { name: "原文依据不够清楚" }));
	fireEvent.change(screen.getByRole("textbox", { name: "补充说明（可选）" }), { target: { value: "示例补充" } });
	fireEvent.click(screen.getByRole("button", { name: "提交本次使用反馈" }));

	expect(await screen.findByRole("status")).toHaveTextContent("本次使用反馈已保存");
	expect(api.submit).toHaveBeenCalledWith(
		{
			understandingLevel: "partly_clear",
			categories: ["evidence"],
			explanation: "示例补充",
			confirmGeneralWords: false,
		},
		{ context: { accountId: "account-1" } },
	);
	expect(JSON.stringify(api.submit.mock.calls[0])).not.toContain("招聘原文");
});

it("keeps usage input after failure and does not announce success", async () => {
	api.submit.mockRejectedValue(new Error("network failure"));
	render(<ProductFeedbackPanel accountId="account-1" />);
	fireEvent.change(screen.getByRole("textbox", { name: "补充说明（可选）" }), { target: { value: "保留这段反馈" } });
	fireEvent.click(screen.getByRole("button", { name: "提交本次使用反馈" }));

	expect(await screen.findByRole("alert")).toHaveTextContent("内容已保留");
	expect(screen.getByRole("textbox", { name: "补充说明（可选）" })).toHaveValue("保留这段反馈");
	expect(screen.queryByRole("status")).toBeNull();
});

it("clears the saved confirmation when the user edits feedback after a successful submission", async () => {
	api.submit.mockResolvedValue({ id: "feedback-3", createdAt: new Date() });
	render(<ProductFeedbackPanel accountId="account-1" />);
	const explanation = screen.getByRole("textbox", { name: "补充说明（可选）" });
	fireEvent.change(explanation, { target: { value: "第一次内容" } });
	fireEvent.click(screen.getByRole("button", { name: "提交本次使用反馈" }));
	expect(await screen.findByRole("status")).toHaveTextContent("本次使用反馈已保存");
	fireEvent.change(explanation, { target: { value: "修改后的新内容" } });
	expect(screen.queryByRole("status")).toBeNull();
	expect(explanation).toHaveValue("修改后的新内容");
});

it("sends general word feedback separately only after explicit confirmation", async () => {
	api.submit.mockResolvedValue({ id: "feedback-2", createdAt: new Date() });
	render(<ProductFeedbackPanel accountId="account-1" />);
	const words = screen.getByRole("textbox", { name: "你想反馈的通用词语（可选）" });
	fireEvent.change(words, { target: { value: "按钮文案示例" } });
	const send = screen.getByRole("button", { name: "单独提交通用词语反馈" });
	expect(send).toBeDisabled();
	fireEvent.click(screen.getByRole("checkbox", { name: /我确认这段内容只涉及通用词语/ }));
	fireEvent.click(send);

	expect(await screen.findByRole("status")).toHaveTextContent("通用词语反馈已单独保存");
	expect(api.submit).toHaveBeenCalledWith(
		{ generalWords: "按钮文案示例", confirmGeneralWords: true },
		{ context: { accountId: "account-1" } },
	);
	const payload = api.submit.mock.calls[0]?.[0] as Record<string, unknown>;
	expect(payload).toEqual({ generalWords: "按钮文案示例", confirmGeneralWords: true });
	expect(payload).not.toHaveProperty("categories");
	expect(payload).not.toHaveProperty("explanation");
});

it("keeps confirmed general wording after submission failure", async () => {
	api.submit.mockRejectedValue(new Error("network failure"));
	render(<ProductFeedbackPanel accountId="account-1" />);
	fireEvent.change(screen.getByRole("textbox", { name: "你想反馈的通用词语（可选）" }), {
		target: { value: "保留通用文案" },
	});
	fireEvent.click(screen.getByRole("checkbox", { name: /我确认这段内容只涉及通用词语/ }));
	fireEvent.click(screen.getByRole("button", { name: "单独提交通用词语反馈" }));

	expect(await screen.findByRole("alert")).toHaveTextContent("内容已保留");
	expect(screen.getByRole("textbox", { name: "你想反馈的通用词语（可选）" })).toHaveValue("保留通用文案");
	expect(screen.getByRole("checkbox", { name: /我确认这段内容只涉及通用词语/ })).toBeChecked();
	expect(screen.queryByRole("status")).toBeNull();
});

it("lets signed-out readers skip the optional panel without submitting", () => {
	render(<ProductFeedbackPanel accountId={null} />);
	expect(screen.getByText("登录后可以提交反馈。你也可以直接跳过。")).toBeTruthy();
	expect(screen.getByRole("button", { name: "提交本次使用反馈" })).toBeDisabled();
	expect(screen.getByRole("button", { name: "单独提交通用词语反馈" })).toBeDisabled();
	expect(api.submit).not.toHaveBeenCalled();
});
