import type { RouterInput } from "@/api/client";
import { useLingui } from "@lingui/react/macro";
import { useLayoutEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { client } from "@/api/client";
import { getAccountScope } from "@/auth/session";
import { Banner, Button, Card, Text, TextArea, useTheme } from "@/ui";

const understandingOptions = [
	["clear", "清楚"] as const,
	["partly_clear", "部分清楚"] as const,
	["unclear", "不清楚"] as const,
];
const categoryOptions = [
	["requirements", "要求说明"] as const,
	["evidence", "原文依据"] as const,
	["risks", "风险提示"] as const,
	["next_steps", "下一步建议"] as const,
	["other", "其他"] as const,
];

/** Optional feedback only; no reading, resume, or experience fields are accepted or sent. */
export function ProductFeedbackPanel({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
	const { t } = useLingui();
	const { colors, space } = useTheme();
	const scope = getAccountScope();
	const scopeRef = useRef(scope);
	const [open, setOpen] = useState(initiallyOpen);
	const [understanding, setUnderstanding] = useState<RouterInput["productFeedback"]["submit"]["understandingLevel"]>();
	const [categories, setCategories] = useState<NonNullable<RouterInput["productFeedback"]["submit"]["categories"]>>([]);
	const [explanation, setExplanation] = useState("");
	const [generalWords, setGeneralWords] = useState("");
	const [confirmGeneralWords, setConfirmGeneralWords] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [submitted, setSubmitted] = useState(false);
	useLayoutEffect(() => {
		scopeRef.current = scope;
	}, [scope]);

	const toggleCategory = (category: (typeof categoryOptions)[number][0]) => {
		setCategories((current = []) =>
			current.includes(category) ? current.filter((item) => item !== category) : [...current, category],
		);
		setError("");
		setSubmitted(false);
	};
	const submit = async () => {
		if (!scope || busy) return;
		if (generalWords.trim() && !confirmGeneralWords) {
			setError(t`请确认或清空“通用词语反馈”后再提交；未确认的词语不会发送。`);
			return;
		}
		if (!understanding && categories.length === 0 && !explanation.trim() && !generalWords.trim()) {
			setError(t`请至少选择一项反馈，或跳过。`);
			return;
		}
		const requestScope = scope;
		const input: RouterInput["productFeedback"]["submit"] = {
			categories,
			confirmGeneralWords: confirmGeneralWords && !!generalWords.trim(),
			...(understanding ? { understandingLevel: understanding } : {}),
			...(explanation.trim() ? { explanation: explanation.trim() } : {}),
			...(confirmGeneralWords && generalWords.trim() ? { generalWords: generalWords.trim() } : {}),
		};
		setBusy(true);
		setError("");
		setSubmitted(false);
		try {
			await client.productFeedback.submit(input, { context: { scope: requestScope } });
			if (scopeRef.current !== requestScope) return;
			setUnderstanding(undefined);
			setCategories([]);
			setExplanation("");
			setGeneralWords("");
			setConfirmGeneralWords(false);
			setSubmitted(true);
		} catch {
			if (scopeRef.current === requestScope) setError(t`反馈未能保存。你的输入仍保留，可以重试或跳过。`);
		} finally {
			if (scopeRef.current === requestScope) setBusy(false);
		}
	};

	return (
		<Card style={{ gap: space.s3 }}>
			<Text variant="title">{t`可选：告诉我们这次使用体验`}</Text>
			<Text color="ink3">{t`完全自愿，可以跳过。反馈只保存你在下方主动填写的内容，不会附带招聘启事、简历或经历。请勿填写敏感个人信息。`}</Text>
			{!open ? (
				<Button label={t`填写使用反馈（可跳过）`} variant="secondary" onPress={() => setOpen(true)} />
			) : (
				<View style={{ gap: space.s3 }}>
					<Text weight={600}>{t`理解程度（选一项，可不选）`}</Text>
					{understandingOptions.map(([value, label]) => (
						<Pressable
							key={value}
							accessibilityRole="radio"
							accessibilityState={{ checked: understanding === value }}
							onPress={() => {
								setUnderstanding(value);
								setError("");
								setSubmitted(false);
							}}
							style={{ paddingVertical: space.s1 }}
						>
							<Text>
								{understanding === value ? "◉" : "○"} {label}
							</Text>
						</Pressable>
					))}
					<Text weight={600}>{t`遇到的问题（可多选，可不选）`}</Text>
					{categoryOptions.map(([value, label]) => (
						<Pressable
							key={value}
							accessibilityRole="checkbox"
							accessibilityState={{ checked: categories.includes(value) }}
							onPress={() => toggleCategory(value)}
							style={{ paddingVertical: space.s1 }}
						>
							<Text>
								{categories.includes(value) ? "☑" : "□"} {label}
							</Text>
						</Pressable>
					))}
					<TextArea
						label={t`补充说明（可选）`}
						value={explanation}
						onChangeText={(value) => {
							setExplanation(value);
							setError("");
							setSubmitted(false);
						}}
						maxLength={2000}
						minLines={3}
					/>
					<View style={{ borderTopWidth: 1, borderColor: colors.line, paddingTop: space.s3, gap: space.s2 }}>
						<Text weight={600}>{t`通用词语反馈（单独选择是否发送）`}</Text>
						<Text color="ink3">{t`例如：某个通用术语的解释建议。不要粘贴招聘启事、简历或个人经历。此栏不会自动填写，也不会发送给 AI。`}</Text>
						<TextArea
							label={t`你主动输入的通用词语建议`}
							value={generalWords}
							onChangeText={(value) => {
								setGeneralWords(value);
								setConfirmGeneralWords(false);
								setError("");
								setSubmitted(false);
							}}
							maxLength={1000}
							minLines={2}
						/>
						{generalWords.trim() ? (
							<Pressable
								accessibilityRole="checkbox"
								accessibilityState={{ checked: confirmGeneralWords }}
								onPress={() => {
									setConfirmGeneralWords(!confirmGeneralWords);
									setError("");
									setSubmitted(false);
								}}
								style={{ paddingVertical: space.s2 }}
							>
								<Text>
									{confirmGeneralWords ? "☑" : "□"} {t`我确认只提交上方通用词语建议，不含岗位原文、简历或个人经历。`}
								</Text>
							</Pressable>
						) : null}
					</View>
					{error ? <Banner tone="danger" message={error} /> : null}
					{submitted ? <Banner tone="info" message={t`感谢反馈，已成功保存。`} /> : null}
					<View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s2 }}>
						<Button label={t`提交反馈`} loading={busy} disabled={busy} onPress={() => void submit()} />
						<Button label={t`跳过`} variant="secondary" disabled={busy} onPress={() => setOpen(false)} />
					</View>
				</View>
			)}
		</Card>
	);
}
