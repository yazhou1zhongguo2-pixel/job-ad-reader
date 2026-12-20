import type { RouterOutput } from "@/api/client";
import type { ApplicationStatus } from "@reactive-resume/schema/applications/data";
import { useLingui } from "@lingui/react/macro";
import { useRouter } from "expo-router";
import { useState } from "react";
import { client, prepareRpc } from "@/api/client";
import { getAccountScope } from "@/auth/session";
import { routes } from "@/routes";
import { Banner, Button, Card, SelectSheet, Text, TextArea, TextField, useTheme } from "@/ui";

type LinkedApplication = NonNullable<RouterOutput["jobReadings"]["get"]["application"]>;
const stages: { value: ApplicationStatus; label: string }[] = [
	{ value: "saved", label: "已收藏" },
	{ value: "applied", label: "已投递" },
	{ value: "screening", label: "筛选中" },
	{ value: "interview", label: "面试中" },
	{ value: "offer", label: "已获录用" },
	{ value: "closed", label: "已结束" },
];

export function JobBoardLinkPanel({ application, scope }: { application: LinkedApplication; scope: string | null }) {
	const { t } = useLingui();
	const { space } = useTheme();
	const router = useRouter();
	const [company, setCompany] = useState(application.company);
	const [role, setRole] = useState(application.role);
	const [status, setStatus] = useState(application.status as ApplicationStatus);
	const [todo, setTodo] = useState("");
	const [date, setDate] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");
	const current = () => scope !== null && getAccountScope() === scope;
	const save = async () => {
		if (!current()) {
			setError(t`请登录原账号后继续。`);
			return;
		}
		if (!company.trim() || !role.trim()) {
			setError(t`请填写公司和职位名称。`);
			return;
		}
		setBusy(true);
		setError("");
		setNotice("");
		try {
			await prepareRpc(client.applications.update, {
				id: application.id,
				company: company.trim(),
				role: role.trim(),
				status,
			});
			if (current()) setNotice(t`公司、职位和阶段已更新到此岗位的现有关联记录。`);
		} catch {
			if (current()) setError(t`保存失败，输入仍保留。请重试。`);
		} finally {
			if (current()) setBusy(false);
		}
	};
	const saveTodo = async () => {
		if (!current()) {
			setError(t`请登录原账号后继续。`);
			return;
		}
		if (!todo.trim()) return;
		setBusy(true);
		setError("");
		setNotice("");
		try {
			await prepareRpc(client.applications.addNote, {
				id: application.id,
				text: todo.trim(),
				...(date ? { date } : {}),
			});
			if (current()) {
				setTodo("");
				setDate("");
				setNotice(t`下一步已保存到岗位活动记录；这不会发送消息或投递申请。`);
			}
		} catch {
			if (current()) setError(t`待办保存失败，输入仍保留。请重试。`);
		} finally {
			if (current()) setBusy(false);
		}
	};

	return (
		<Card style={{ gap: space.s3 }}>
			<Text variant="title">{t`已在求职看板`}</Text>
			<Text>{t`此岗位已关联求职看板记录。你可以完善信息，不会创建重复岗位。`}</Text>
			<Text color="ink3">{t`当前：${application.company} · ${application.role} · ${stages.find((stage) => stage.value === application.status)?.label ?? application.status}`}</Text>
			<TextField label={t`公司`} value={company} onChangeText={setCompany} maxLength={200} />
			<TextField label={t`职位`} value={role} onChangeText={setRole} maxLength={200} />
			<SelectSheet label={t`当前阶段`} value={status} options={stages} onChange={setStatus} disabled={busy} />
			<Button label={t`保存岗位信息和阶段`} onPress={() => void save()} disabled={busy} loading={busy} />
			<TextArea label={t`下一步（活动记录）`} value={todo} onChangeText={setTodo} maxLength={1000} minLines={2} />
			<TextField label={t`日期（选填，YYYY-MM-DD）`} value={date} onChangeText={setDate} maxLength={10} />
			<Text color="ink3">{t`下一步会作为时间线活动记录保存，不是自动提醒；不会联系招聘方或自动投递。`}</Text>
			<Button label={t`保存下一步活动`} onPress={() => void saveTodo()} disabled={busy || !todo.trim()} />
			<Button
				variant="secondary"
				label={t`打开求职看板`}
				onPress={() => router.push(routes.applicationDetails(application.id))}
			/>
			{error ? <Banner tone="danger" message={error} /> : null}
			{notice ? <Banner tone="accent" message={notice} /> : null}
		</Card>
	);
}
