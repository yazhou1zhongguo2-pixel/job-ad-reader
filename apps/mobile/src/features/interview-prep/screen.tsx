import type { RouterOutput } from "@/api/client";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { client } from "@/api/client";
import { getAccountScope } from "@/auth/session";
import { Banner, Button, Card, Text, TextArea, useTheme } from "@/ui";

type Reading = RouterOutput["jobReadings"]["analyze"];
type Prep = RouterOutput["interviewPrep"]["generate"];
type Destination = RouterOutput["interviewPrep"]["destination"];
type Saved = RouterOutput["interviewPrep"]["list"][number];
type Fact = { id: string; text: string };
type Preview = { posting: string; facts: Fact[]; destination: Destination };
type InterviewPrepScreenProps = {
	reading: Reading;
	scope: string;
	initialPrepId?: string | undefined;
};

function safeError(cause: unknown, fallback: string, conflict: string, unavailable: string) {
	if (cause && typeof cause === "object" && "code" in cause) {
		const code = (cause as { code?: unknown }).code;
		if (code === "CONFLICT") return conflict;
		if (code === "PRECONDITION_FAILED") return unavailable;
	}
	return fallback;
}

function factsFor(reading: Reading): Fact[] {
	const profile = reading.profile;
	return [
		...(profile.major.trim() ? [{ id: "major", text: `专业：${profile.major.trim()}` }] : []),
		...profile.certificates.map((text, index) => ({ id: `certificate-${index}`, text: `证书：${text}` })),
		...profile.skills.map((text, index) => ({ id: `skill-${index}`, text: `技能：${text}` })),
		...(profile.experience.trim() ? [{ id: "experience", text: `经历：${profile.experience.trim()}` }] : []),
	];
}

export function InterviewPrepScreen({ reading, scope, initialPrepId }: InterviewPrepScreenProps) {
	const { t } = useLingui();
	const { space } = useTheme();
	const readingId = reading.id ?? "";
	const availableFacts = factsFor(reading);
	const [selected, setSelected] = useState<string[]>([]);
	const [extra, setExtra] = useState("");
	const [preview, setPreview] = useState<Preview | null>(null);
	const [review, setReview] = useState(false);
	const [reviewError, setReviewError] = useState("");
	const [selectionError, setSelectionError] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [result, setResult] = useState<Prep | null>(null);
	const [saved, setSaved] = useState<Saved[]>([]);
	const facts = [
		...availableFacts.filter((fact) => selected.includes(fact.id)),
		...(extra.trim() ? [{ id: "user-added", text: extra.trim() }] : []),
	];
	const toggleFact = (id: string) => {
		setSelectionError("");
		setSelected((value) => {
			if (value.includes(id)) return value.filter((item) => item !== id);
			if (value.length + (extra.trim() ? 1 : 0) >= 10) {
				setSelectionError(t`最多选择或补充 10 条事实，请先取消一项。`);
				return value;
			}
			return [...value, id];
		});
	};
	const current = () => getAccountScope() === scope;

	const loadSaved = async () => {
		try {
			const items = await client.interviewPrep.list({ jobReadingId: readingId }, { context: { scope } });
			if (current()) setSaved(items);
		} catch (cause) {
			if (current())
				setError(
					safeError(
						cause,
						t`读取已保存练习失败。`,
						t`岗位或账号状态已变化，请重新载入后再试。`,
						t`AI 服务暂不可用，请检查设置后重试。`,
					),
				);
		}
	};
	useEffect(() => {
		let active = true;
		client.interviewPrep
			.list({ jobReadingId: readingId }, { context: { scope } })
			.then((items) => {
				if (active && getAccountScope() === scope) {
					setSaved(items);
					if (initialPrepId) {
						const selectedPrep = items.find((item) => item.id === initialPrepId);
						if (selectedPrep) setResult(selectedPrep as Prep);
						else setError(t`这套面试准备记录当前不可用，请从“我的”重新选择。`);
					}
				}
			})
			.catch((cause) => {
				if (active && getAccountScope() === scope)
					setError(
						safeError(
							cause,
							t`读取已保存练习失败。`,
							t`岗位或账号状态已变化，请重新载入后再试。`,
							t`AI 服务暂不可用，请检查设置后重试。`,
						),
					);
			});
		return () => {
			active = false;
		};
	}, [readingId, scope, t, initialPrepId]);

	const prepare = async () => {
		setError("");
		setReviewError("");
		if (facts.length > 10) {
			setError(t`最多选择或补充 10 条事实。`);
			return;
		}
		setBusy(true);
		try {
			const found = await client.interviewPrep.destination({}, { context: { scope } });
			if (!current()) return;
			if (!found.available) throw new Error(t`尚未配置可用的 AI 服务。`);
			setPreview({ posting: reading.posting, facts: facts.map((fact) => ({ ...fact })), destination: found });
			setReviewError("");
			setReview(true);
		} catch (cause) {
			if (current())
				setError(
					safeError(
						cause,
						t`无法读取 AI 服务配置。`,
						t`AI 服务配置已变化，请重新预览后再试。`,
						t`尚未配置可用的 AI 服务。`,
					),
				);
		} finally {
			if (current()) setBusy(false);
		}
	};
	const generate = async () => {
		if (!preview) return;
		setBusy(true);
		setReviewError("");
		try {
			const latestDestination = await client.interviewPrep.destination({}, { context: { scope } });
			const factsChanged = JSON.stringify(facts) !== JSON.stringify(preview.facts);
			if (
				!current() ||
				!latestDestination.available ||
				latestDestination.destination !== preview.destination.destination ||
				reading.posting !== preview.posting ||
				factsChanged
			) {
				if (current()) {
					setError(t`岗位、自述事实或 AI 目的地已变化。请重新预览后再确认。`);
					setReview(false);
				}
				return;
			}
			const generated = await client.interviewPrep.generate(
				{
					jobReadingId: readingId,
					selectedFacts: preview.facts,
					consent: true,
					destination: preview.destination.destination,
				},
				{ context: { scope } },
			);
			if (!current()) return;
			setResult(generated);
			setReview(false);
			await loadSaved();
		} catch (cause) {
			if (current())
				setReviewError(
					safeError(
						cause,
						t`生成未完成。输入内容仍保留，可以重试。`,
						t`AI 目的地或岗位状态已变化。请重新预览后再试。`,
						t`AI 服务暂不可用。输入内容仍保留，可以重试。`,
					),
				);
		} finally {
			if (current()) setBusy(false);
		}
	};
	const showPrep = (prep: Saved) => setResult(prep as Prep);

	return (
		<View style={{ gap: space.s3 }}>
			<Card style={{ gap: space.s3 }}>
				<Text variant="title">{t`面试准备练习`}</Text>
				<Text>{t`以下问题为基于岗位原文生成的模拟题，不是真题。只会发送岗位原文和你在此选择的自述事实。`}</Text>
				{availableFacts.length ? (
					availableFacts.map((fact) => {
						const checked = selected.includes(fact.id);
						return (
							<Pressable
								key={fact.id}
								accessibilityRole="checkbox"
								accessibilityState={{ checked }}
								onPress={() => toggleFact(fact.id)}
							>
								<Text>
									{checked ? "☑" : "□"} {fact.text}
								</Text>
							</Pressable>
						);
					})
				) : (
					<Text color="ink3">{t`没有已填写的自述事实。可补充真实经历，或仅按岗位要求生成模拟题。`}</Text>
				)}
				{selectionError ? <Banner tone="warn" message={selectionError} /> : null}
				<Text color="ink3">{t`可选择 0 至 10 条。选择 0 条表示暂无或暂不提供自述；这不表示你没有相关资格或经历。`}</Text>
				<TextArea
					label={t`补充真实事实（选填）`}
					value={extra}
					onChangeText={(value) => {
						setExtra(value);
						setSelectionError("");
					}}
					maxLength={4000}
					minLines={3}
				/>
				<Button label={t`预览并继续`} disabled={busy} loading={busy} onPress={() => void prepare()} />
				{error ? <Banner tone="danger" message={error} /> : null}
			</Card>
			{review && preview ? (
				<Card style={{ gap: space.s3 }}>
					<Text variant="title">{t`确认发送内容与目的地`}</Text>
					<Text>{t`服务：${preview.destination.label} · ${preview.destination.provider} · ${preview.destination.model} · ${preview.destination.host}`}</Text>
					<Text>
						{t`完整岗位原文：`}
						{preview.posting}
					</Text>
					<Text>
						{t`选中的自述事实：`}
						{preview.facts.length ? preview.facts.map((fact) => fact.text).join("\n") : t`未选择或补充事实`}
					</Text>
					<Text>{t`确认后将以上岗位原文和事实发送给所示 AI 服务。内容只用于生成模拟题，并保存为本岗位的面试准备记录。`}</Text>
					{reviewError ? <Banner tone="danger" message={reviewError} /> : null}
					<Button label={t`返回修改`} variant="secondary" onPress={() => setReview(false)} disabled={busy} />
					<Button label={t`同意并生成模拟题`} loading={busy} disabled={busy} onPress={() => void generate()} />
				</Card>
			) : null}
			{initialPrepId && result ? (
				<Text color="ink3">{t`正在查看已保存的面试准备，不会发送资料或调用 AI。`}</Text>
			) : null}
			{result ? <PrepResult prep={result} onClose={() => setResult(null)} /> : null}
			{saved.length ? (
				<Card style={{ gap: space.s2 }}>
					<Text weight={600}>{t`已保存的面试准备`}</Text>
					{saved.map((item) => (
						<Button
							key={item.id}
							variant="secondary"
							label={`${new Date(item.createdAt).toLocaleString()} · ${item.questions.length} 题`}
							onPress={() => showPrep(item)}
						/>
					))}
				</Card>
			) : null}
		</View>
	);
}

function PrepResult({ prep, onClose }: { prep: Prep; onClose: () => void }) {
	const { t } = useLingui();
	const { space } = useTheme();
	return (
		<Card style={{ gap: space.s3 }}>
			<Text variant="title">{t`模拟面试问题 · ${prep.questions.length} 题`}</Text>
			<Text>{t`问题根据岗位原文模拟生成，不是真题，也不代表招聘方实际提问。回答时只使用自己的真实经历。`}</Text>
			{prep.questions.map((question, index) => (
				<View key={`${index}-${question.question}`} style={{ gap: space.s1 }}>
					<Text weight={600}>
						{index + 1}. {question.question}
					</Text>
					<Text color="ink3">
						{t`岗位依据：`}
						{question.evidenceQuote}
					</Text>
					<Text>
						{t`组织思路：`}
						{question.approach}
					</Text>
				</View>
			))}
			<Button variant="secondary" label={t`收起`} onPress={onClose} />
		</Card>
	);
}
