import type { RouterOutput } from "@/libs/orpc/client";
import { useState } from "react";
import { getAccountId } from "@/libs/auth/account-scope";
import { client } from "@/libs/orpc/client";

type ApplicationSummary = NonNullable<NonNullable<RouterOutput["jobReadings"]["get"]>["application"]>;
type Application = RouterOutput["applications"]["getById"];
type Stage = Application["status"];

const stages: { value: Stage; label: string }[] = [
	{ value: "saved", label: "已收藏" },
	{ value: "applied", label: "已投递" },
	{ value: "screening", label: "筛选中" },
	{ value: "interview", label: "面试中" },
	{ value: "offer", label: "已获录用" },
	{ value: "closed", label: "已结束" },
];
const fieldClass = "w-full rounded-md border border-line bg-surface px-3 py-2 text-ink";

export function JobBoardLinkPanel({
	application: initial,
	accountId,
}: {
	application: ApplicationSummary;
	accountId: string | null;
}) {
	const [company, setCompany] = useState(initial.company);
	const [role, setRole] = useState(initial.role);
	const [status, setStatus] = useState<Stage>(initial.status as Stage);
	const [todo, setTodo] = useState("");
	const [date, setDate] = useState("");
	const [saved, setSaved] = useState(initial);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");
	const options = { context: { ...(accountId ? { accountId } : {}), bound: true } };
	const current = () => !accountId || getAccountId() === accountId;

	const save = async () => {
		if (!accountId) {
			setError("请登录后管理求职看板。");
			return;
		}
		setBusy(true);
		setError("");
		setNotice("");
		try {
			const updated = await client.applications.update(
				{ id: saved.id, company: company.trim(), role: role.trim(), status },
				options,
			);
			if (!current()) return;
			setSaved({ id: updated.id, company: updated.company, role: updated.role, status: updated.status });
			setNotice("岗位信息和阶段已保存到现有关联记录。");
		} catch {
			if (current()) setError("保存失败，输入仍保留。请检查岗位名称后重试。");
		} finally {
			if (current()) setBusy(false);
		}
	};

	const addTodo = async () => {
		if (!accountId) {
			setError("请登录后管理求职看板。");
			return;
		}
		if (!todo.trim()) return;
		setBusy(true);
		setError("");
		setNotice("");
		try {
			await client.applications.addNote({ id: saved.id, text: todo.trim(), ...(date ? { date } : {}) }, options);
			if (!current()) return;
			setTodo("");
			setDate("");
			setNotice("下一步已加入岗位活动记录；系统不会代你投递。");
		} catch {
			if (current()) setError("待办保存失败，输入仍保留。请重试。");
		} finally {
			if (current()) setBusy(false);
		}
	};

	return (
		<section aria-labelledby={`job-board-${saved.id}`} className="rounded-lg border border-line bg-surface p-6">
			<h2 id={`job-board-${saved.id}`} className="text-lg font-semibold">
				已在求职看板
			</h2>
			<p className="mt-1 text-sm text-ink-3">此岗位已有关联记录。修改现有记录，不会另建重复岗位。</p>
			<p className="mt-2 text-sm">
				当前：{saved.company} · {saved.role} ·{" "}
				{stages.find((item) => item.value === saved.status)?.label ?? saved.status}
			</p>
			<div className="mt-4 grid gap-3 sm:grid-cols-2">
				<label className="text-sm">
					公司
					<input
						className={fieldClass}
						value={company}
						onChange={(event) => setCompany(event.target.value)}
						maxLength={200}
					/>
				</label>
				<label className="text-sm">
					职位
					<input
						className={fieldClass}
						value={role}
						onChange={(event) => setRole(event.target.value)}
						maxLength={200}
					/>
				</label>
				<label className="text-sm">
					当前阶段
					<select className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value as Stage)}>
						{stages.map((stage) => (
							<option key={stage.value} value={stage.value}>
								{stage.label}
							</option>
						))}
					</select>
				</label>
			</div>
			<button
				type="button"
				className="mt-3 rounded-md border border-line px-4 py-2 text-sm"
				disabled={busy}
				onClick={() => void save()}
			>
				保存岗位信息和阶段
			</button>
			<div className="mt-5 grid gap-3 sm:grid-cols-[1fr_12rem]">
				<label className="text-sm">
					下一步待办
					<input
						className={fieldClass}
						value={todo}
						onChange={(event) => setTodo(event.target.value)}
						maxLength={1000}
						placeholder="例如：向招聘方确认工作时间"
					/>
				</label>
				<label className="text-sm">
					日期（选填）
					<input type="date" className={fieldClass} value={date} onChange={(event) => setDate(event.target.value)} />
				</label>
			</div>
			<button
				type="button"
				className="mt-3 rounded-md border border-line px-4 py-2 text-sm"
				disabled={busy || !todo.trim()}
				onClick={() => void addTodo()}
			>
				保存下一步
			</button>
			<a
				className="ms-3 inline-block text-sm text-accent underline"
				href={`/dashboard/applications/${encodeURIComponent(saved.id)}`}
			>
				打开求职看板
			</a>
			{error ? (
				<p role="alert" className="mt-3 text-sm text-danger-text">
					{error}
				</p>
			) : null}
			{notice ? (
				<p role="status" className="mt-3 text-sm text-ink-2">
					{notice}
				</p>
			) : null}
		</section>
	);
}
