import type { RouterOutput } from "@/api/client";
import type { ComponentRef } from "react";
import type { KeyboardAwareScrollViewRef } from "react-native-keyboard-controller";
import { useLingui } from "@lingui/react/macro";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Alert, findNodeHandle, Pressable, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { client } from "@/api/client";
import { getAccountScope, useSession } from "@/auth/session";
import { Banner, Button, Card, Text, TextArea, TextField, useTheme } from "@/ui";
import { useKeyboardScrollSpace } from "@/ui/keyboard";

type Reading = RouterOutput["jobReadings"]["analyze"];
type Item = RouterOutput["jobReadings"]["list"]["items"][number];
const split = (value: string) =>
	value
		.split(/[,，、\n]/u)
		.map((item) => item.trim())
		.filter(Boolean);
const presetSkillValues = [
	"Excel",
	"Word 文档",
	"PPT 汇报",
	"表格整理",
	"数据录入与核对",
	"财务软件",
	"ERP 系统",
	"商品上架",
	"网店运营",
	"客户沟通",
	"售后处理",
	"收银",
	"库存盘点",
	"直播",
	"短视频剪辑",
	"图文排版",
	"资料整理",
	"团队协作",
] as const;
const isPresetSkill = (skill: string) => presetSkillValues.some((value) => value === skill);

export function JobReadingsScreen() {
	const session = useSession();
	const router = useRouter();
	const { returnTo, readingId } = useLocalSearchParams<{ returnTo?: string; readingId?: string }>();
	const scope = getAccountScope();
	const onReadingSaved = returnTo === "/interview-prep" ? () => router.replace("/interview-prep") : undefined;
	return (
		<JobReadingsContent
			key={`${scope ?? "signed-out"}:${typeof readingId === "string" ? readingId : "new"}`}
			scope={scope}
			signedIn={session.status === "signed-in"}
			readingId={typeof readingId === "string" ? readingId : undefined}
			onReadingSaved={onReadingSaved}
		/>
	);
}

function JobReadingsContent({
	scope,
	signedIn,
	readingId,
	onReadingSaved,
}: {
	scope: string | null;
	signedIn: boolean;
	readingId?: string | undefined;
	onReadingSaved?: (() => void) | undefined;
}) {
	const { t } = useLingui();
	const router = useRouter();
	const { space, colors } = useTheme();
	const insets = useSafeAreaInsets();
	const keyboardSpace = useKeyboardScrollSpace();
	const presetSkills = [
		{ value: "Excel", label: t`Excel` },
		{ value: "Word 文档", label: t`Word 文档` },
		{ value: "PPT 汇报", label: t`PPT 汇报` },
		{ value: "表格整理", label: t`表格整理` },
		{ value: "数据录入与核对", label: t`数据录入与核对` },
		{ value: "财务软件", label: t`财务软件` },
		{ value: "ERP 系统", label: t`ERP 系统` },
		{ value: "商品上架", label: t`商品上架` },
		{ value: "网店运营", label: t`网店运营` },
		{ value: "客户沟通", label: t`客户沟通` },
		{ value: "售后处理", label: t`售后处理` },
		{ value: "收银", label: t`收银` },
		{ value: "库存盘点", label: t`库存盘点` },
		{ value: "直播", label: t`直播` },
		{ value: "短视频剪辑", label: t`短视频剪辑` },
		{ value: "图文排版", label: t`图文排版` },
		{ value: "资料整理", label: t`资料整理` },
		{ value: "团队协作", label: t`团队协作` },
	] as const;
	const [posting, setPosting] = useState("");
	const [major, setMajor] = useState("");
	const [certificateChoice, setCertificateChoice] = useState<"" | "has" | "none" | "withhold">("");
	const [certificates, setCertificates] = useState("");
	const [skills, setSkills] = useState("");
	const [otherSkills, setOtherSkills] = useState("");
	const [experience, setExperience] = useState("");
	const [reading, setReading] = useState<Reading | null>(null);
	const [loadedReadingId, setLoadedReadingId] = useState<string | null>(null);
	const [records, setRecords] = useState<Item[] | null>(null);
	const [trash, setTrash] = useState(false);
	const [confirm, setConfirm] = useState<{
		kind: "analyze" | "followUp";
		posting: string;
		profile: Reading["profile"];
		question: string;
		id: string | null;
		destination: string;
		label: string;
	} | null>(null);
	const [question, setQuestion] = useState("");
	const [answer, setAnswer] = useState("");
	const [answerQuestion, setAnswerQuestion] = useState("");
	const [followUpError, setFollowUpError] = useState("");
	const [followUpBusy, setFollowUpBusy] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const currentReadingId = useRef<string | null>(null);
	const readingContextVersion = useRef(0);
	const scrollRef = useRef<KeyboardAwareScrollViewRef | null>(null);
	const answerRef = useRef<ComponentRef<typeof View> | null>(null);
	useEffect(() => {
		if (!answer) return;
		const target = answerRef.current;
		const scroll = scrollRef.current;
		if (!target || !scroll) return;
		target.measureLayout(
			scroll,
			(_x: number, y: number) => {
				scroll.scrollTo({ y: Math.max(0, y - space.s4), animated: true });
				const node = findNodeHandle(target);
				if (node !== null && node !== undefined) AccessibilityInfo.setAccessibilityFocus(node);
			},
			() => {
				const node = findNodeHandle(target);
				if (node !== null && node !== undefined) AccessibilityInfo.setAccessibilityFocus(node);
			},
		);
	}, [answer, space.s4]);
	const profile = {
		major,
		certificates:
			certificateChoice === "none"
				? ["暂无"]
				: certificateChoice === "withhold"
					? ["暂不提供"]
					: certificateChoice === "has"
						? split(certificates)
						: [],
		skills: [...split(skills), ...split(otherSkills)],
		experience,
	};
	const clearFollowUp = useCallback(() => {
		setQuestion("");
		setAnswer("");
		setAnswerQuestion("");
		setFollowUpError("");
		setFollowUpBusy(false);
		setBusy(false);
		setConfirm(null);
	}, [setAnswer, setAnswerQuestion, setBusy, setConfirm, setFollowUpBusy, setFollowUpError, setQuestion]);
	const selectReading = useCallback(
		(next: Reading | null) => {
			readingContextVersion.current += 1;
			currentReadingId.current = next?.id ?? null;
			setReading(next);
			clearFollowUp();
		},
		[clearFollowUp],
	);
	useEffect(() => {
		if (!readingId || !scope || !signedIn) return;
		let active = true;
		void client.jobReadings
			.get({ id: readingId }, { context: { scope } })
			.then((saved) => {
				if (active && getAccountScope() === scope) selectReading(saved);
			})
			.catch(() => {
				if (active && getAccountScope() === scope) setError(t`无法打开这条岗位解读，请重试或选择其他记录。`);
			})
			.finally(() => {
				if (active && getAccountScope() === scope) setLoadedReadingId(readingId);
			});
		return () => {
			active = false;
		};
	}, [readingId, scope, signedIn, selectReading, t]);
	const openingSavedReading = Boolean(readingId && scope && signedIn && loadedReadingId !== readingId);
	const run = async (action: (context: { context: { scope: string } }) => Promise<void>) => {
		if (!scope || !signedIn) {
			setError(t`请先登录后继续。`);
			return;
		}
		setBusy(true);
		setError("");
		try {
			await action({ context: { scope } });
		} catch (cause) {
			if (getAccountScope() === scope) setError(cause instanceof Error ? cause.message : t`请求未完成，请稍后重试。`);
		} finally {
			if (getAccountScope() === scope) setBusy(false);
		}
	};
	const runFollowUp = async (
		expectedReadingId: string | null,
		expectedContextVersion: number,
		action: (options: { context: { scope: string } }) => Promise<void>,
	) => {
		if (!scope || !signedIn) {
			setFollowUpError(t`请先登录后继续。`);
			return;
		}
		setBusy(true);
		setFollowUpBusy(true);
		setFollowUpError("");
		setAnswer("");
		try {
			await action({ context: { scope } });
		} catch (cause) {
			if (
				getAccountScope() !== scope ||
				currentReadingId.current !== expectedReadingId ||
				readingContextVersion.current !== expectedContextVersion
			)
				return;
			if (cause && typeof cause === "object" && "code" in cause && cause.code === "CONFLICT") {
				setConfirm(null);
				setFollowUpError(t`AI 服务配置已变化。请重新发送追问以检查新配置，再确认发送。`);
			} else {
				const message = cause instanceof Error ? cause.message : "";
				setFollowUpError(message === "AI 服务暂不可用，请检查服务设置后重试。" ? message : t`追问未完成，请稍后重试。`);
			}
		} finally {
			if (
				getAccountScope() === scope &&
				currentReadingId.current === expectedReadingId &&
				readingContextVersion.current === expectedContextVersion
			) {
				setBusy(false);
				setFollowUpBusy(false);
			}
		}
	};
	const load = (showTrash: boolean) =>
		void run(async (options) => {
			const result = showTrash
				? await client.jobReadings.listTrash({}, options)
				: await client.jobReadings.list({}, options);
			if (getAccountScope() === scope) {
				setRecords(result.items);
				setTrash(showTrash);
				selectReading(null);
			}
		});
	const prepareConfirmation = (kind: "analyze" | "followUp") => {
		const expectedReadingId = reading?.id ?? null;
		const expectedContextVersion = readingContextVersion.current;
		const action = async (options: { context: { scope: string } }) => {
			const target = await client.jobReadings.destination({}, options);
			if (!target.available || !target.destination) throw new Error(t`AI 服务暂不可用，请检查服务设置后重试。`);
			if (
				getAccountScope() !== scope ||
				currentReadingId.current !== expectedReadingId ||
				readingContextVersion.current !== expectedContextVersion
			)
				return;
			setConfirm({
				kind,
				posting: kind === "followUp" && reading ? reading.posting : posting,
				profile: kind === "followUp" && reading ? reading.profile : profile,
				question,
				id: reading?.id ?? null,
				destination: target.destination,
				label: target.label ?? "",
			});
		};
		if (kind === "followUp") {
			void runFollowUp(expectedReadingId, expectedContextVersion, action);
			return;
		}
		void run(action);
	};
	const sections = [
		["terms", t`词句解释`],
		["conditions", t`条件对照`],
		["gaps", t`差距与待核实`],
		["preparation", t`投递准备`],
		["risks", t`风险提示`],
	] as const;
	return (
		<View
			style={{
				flex: 1,
				backgroundColor: colors.bg,
				paddingLeft: insets.left,
				paddingRight: insets.right,
			}}
		>
			<KeyboardAwareScrollView
				ref={scrollRef}
				extraKeyboardSpace={keyboardSpace}
				bottomOffset={space.s4}
				keyboardShouldPersistTaps="handled"
				contentInsetAdjustmentBehavior="automatic"
				contentContainerStyle={{ padding: space.s4, gap: space.s4 }}
				alwaysBounceVertical
			>
				<View style={{ gap: space.s4 }}>
					<Text variant="heading">{t`读懂招聘启事`}</Text>
					<Text color="ink3">{t`解读仅供参考，具体要求请以招聘方发布的信息为准。`}</Text>
					{openingSavedReading ? <Text color="ink3">正在打开已保存的解读…</Text> : null}
					{error ? <Banner tone="danger" message={error} /> : null}
					<Button
						label={t`新解读`}
						variant="secondary"
						onPress={() => {
							setRecords(null);
							selectReading(null);
						}}
					/>
					<Button label={t`我的记录`} variant="secondary" loading={busy} onPress={() => load(false)} />
					{records ? (
						<View style={{ gap: space.s3 }}>
							<Text variant="title">{trash ? t`回收站` : t`我的记录`}</Text>
							<Button
								label={trash ? t`返回记录` : t`回收站`}
								variant="secondary"
								onPress={() => load(!trash)}
								disabled={busy}
							/>
							{!records.length ? <Text>{trash ? t`回收站是空的。` : t`还没有保存的解读记录。`}</Text> : null}
							{records.map((item) => (
								<Card key={item.id} style={{ gap: space.s3 }}>
									<Text>{item.posting || t`招聘启事`}</Text>
									<Text color="ink3">
										{new Date(item.createdAt).toLocaleString()} · {item.status === "limited" ? t`信息有限` : t`已完成`}
									</Text>
									{trash ? (
										<>
											<Button
												label={t`恢复`}
												disabled={busy}
												onPress={() =>
													void run(async (options) => {
														await client.jobReadings.restore({ id: item.id }, options);
														if (getAccountScope() === scope)
															setRecords((rows) => rows?.filter((row) => row.id !== item.id) ?? null);
													})
												}
											/>
											<Button
												label={t`永久删除`}
												variant="dangerOutline"
												disabled={busy}
												onPress={() =>
													Alert.alert(t`永久删除这条记录？`, t`此操作无法撤销。`, [
														{ text: t`取消`, style: "cancel" },
														{
															text: t`永久删除`,
															style: "destructive",
															onPress: () =>
																void run(async (options) => {
																	await client.jobReadings.purge({ id: item.id }, options);
																	if (getAccountScope() === scope)
																		setRecords((rows) => rows?.filter((row) => row.id !== item.id) ?? null);
																}),
														},
													])
												}
											/>
										</>
									) : (
										<>
											<Button
												label={t`查看`}
												disabled={busy}
												onPress={() =>
													void run(async (options) => {
														const result = await client.jobReadings.get({ id: item.id }, options);
														if (getAccountScope() === scope) {
															setRecords(null);
															selectReading(result);
														}
													})
												}
											/>
											<Button
												label={t`移入回收站`}
												variant="secondary"
												disabled={busy}
												onPress={() =>
													void run(async (options) => {
														await client.jobReadings.trash({ id: item.id }, options);
														if (getAccountScope() === scope)
															setRecords((rows) => rows?.filter((row) => row.id !== item.id) ?? null);
													})
												}
											/>
										</>
									)}
								</Card>
							))}
						</View>
					) : reading ? (
						<View style={{ gap: space.s4 }}>
							<Text variant="title">{t`解读结果`}</Text>
							<Text>
								{reading.status === "limited"
									? t`有限模式：部分内容无法完成解读，请结合原文继续核对。`
									: t`根据你提供的内容整理，请以招聘方原文为准。`}
							</Text>
							<Text>
								{reading.saveStatus === "saved"
									? t`已保存到我的记录`
									: t`记录未保存，请在短时间内重试；服务重启后无法重试。`}
							</Text>
							{reading.retryToken && reading.saveStatus === "failed" ? (
								<Button
									label={t`重试保存`}
									loading={busy}
									onPress={() =>
										void run(async (options) => {
											if (!reading.retryToken) return;
											const result = await client.jobReadings.retrySave({ retryToken: reading.retryToken }, options);
											if (getAccountScope() === scope) {
												const full = await client.jobReadings.get({ id: result.id }, options);
												if (getAccountScope() === scope) setReading({ ...full, saveStatus: "saved" });
												if (getAccountScope() === scope) onReadingSaved?.();
											}
										})
									}
								/>
							) : null}
							<Button
								label={t`恢复输入并编辑`}
								variant="secondary"
								onPress={() => {
									setPosting(reading.posting);
									setMajor(reading.profile.major);
									const certificateValues = reading.profile.certificates;
									setCertificateChoice(
										certificateValues[0] === "暂无"
											? "none"
											: certificateValues[0] === "暂不提供"
												? "withhold"
												: certificateValues.length
													? "has"
													: "",
									);
									setCertificates(
										certificateValues.filter((value) => value !== "暂无" && value !== "暂不提供").join("、"),
									);
									setSkills(reading.profile.skills.filter(isPresetSkill).join("、"));
									setOtherSkills(reading.profile.skills.filter((skill) => !isPresetSkill(skill)).join("、"));
									setExperience(reading.profile.experience);
									selectReading(null);
								}}
							/>
							{sections.map(([key, title]) => (
								<Card key={key} style={{ gap: space.s2 }}>
									<Text variant="title">{title}</Text>
									{reading.blocks[key].length ? (
										reading.blocks[key].map((item, index) => (
											<View key={`${item.title}-${index}`} style={{ gap: space.s1 }}>
												<Text weight={600}>
													{item.title} {item.state}
												</Text>
												<Text>{item.detail}</Text>
												{item.quote ? (
													<Text color="ink3">
														{t`原文：`}
														{item.quote}
													</Text>
												) : null}
												{item.source ? (
													<Text color="ink3">
														{t`来源：`}
														{item.source}
													</Text>
												) : null}
											</View>
										))
									) : (
										<Text>{t`暂无可展示内容；这不代表没有相关要求或风险。`}</Text>
									)}
								</Card>
							))}
							<TextArea
								label={t`追问内容`}
								value={question}
								onChangeText={(value) => {
									setQuestion(value);
									setFollowUpError("");
									setAnswer("");
									setAnswerQuestion("");
								}}
								maxLength={1000}
							/>
							<Button
								label={t`发送追问`}
								disabled={!reading.id || !question.trim() || busy}
								onPress={() => prepareConfirmation("followUp")}
							/>
							{!reading.id ? <Text>{t`记录保存后可继续追问。`}</Text> : null}
							{followUpBusy ? (
								<Text accessibilityRole="status">
									{confirm?.kind === "followUp" ? t`正在发送追问，请稍候…` : t`正在检查可用 AI 服务，请稍候…`}
								</Text>
							) : null}
							{followUpError ? <Banner tone="danger" message={followUpError} /> : null}
							{answer ? (
								<Card style={{ gap: space.s2 }}>
									<View ref={answerRef} accessible accessibilityRole="text" accessibilityLiveRegion="polite">
										<Text weight={600}>
											{t`追问：`}
											{answerQuestion}
										</Text>
										<Text>{answer}</Text>
									</View>
								</Card>
							) : null}
							<Card style={{ gap: space.s2 }}>
								<Text weight={600}>{t`接下来可以做`}</Text>
								<Text color="ink3">{t`解读已保存后，可以继续准备面试、制作简历或记录求职进度。`}</Text>
								<Button label={t`我的记录`} variant="secondary" loading={busy} onPress={() => load(false)} />
								<Button label={t`准备面试`} onPress={() => router.push("/interview-prep")} />
								<Button label={t`制作简历`} variant="secondary" onPress={() => router.push("/resumes")} />
								<Button
									label={t`查看求职看板`}
									variant="secondary"
									onPress={() => router.push("/applications/board")}
								/>
								<Button label={t`提交反馈`} variant="secondary" onPress={() => router.push("/product-feedback")} />
							</Card>
						</View>
					) : (
						<View style={{ gap: space.s4 }}>
							<TextArea
								label={t`招聘启事原文`}
								helper={t`请粘贴完整文本，包括岗位职责、任职条件和报名说明。可以在大屏设备上拖动输入框右下角调整大小。`}
								value={posting}
								onChangeText={setPosting}
								maxLength={8000}
								minLines={12}
							/>
							<Text variant="title">{t`关于你（均为选填）`}</Text>
							<Text color="ink3">{t`只填写愿意用于本次解读的信息；不填写也可以继续。`}</Text>
							<TextField label={t`专业`} value={major} onChangeText={setMajor} maxLength={200} />
							<View accessibilityRole="radiogroup" accessibilityLabel={t`证书情况`} style={{ gap: space.s2 }}>
								<Text weight={600}>{t`证书（选填）`}</Text>
								<Text color="ink3">{t`先选择是否提供证书信息。只有选择“有”时，才会发送下方填写的证书名称。`}</Text>
								<View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s2 }}>
									{(
										[
											["has", t`有`],
											["none", t`没有`],
											["withhold", t`暂不提供`],
										] as const
									).map(([value, label]) => {
										const checked = certificateChoice === value;
										return (
											<Pressable
												key={value}
												accessibilityRole="radio"
												accessibilityLabel={label}
												accessibilityState={{ checked }}
												onPress={() => setCertificateChoice(value)}
												style={{
													minHeight: 44,
													paddingHorizontal: space.s3,
													justifyContent: "center",
													borderWidth: 1,
													borderColor: checked ? colors.accent : colors.line,
													borderRadius: 12,
												}}
											>
												<Text>
													{checked ? "◉" : "○"} {label}
												</Text>
											</Pressable>
										);
									})}
								</View>
								{certificateChoice === "has" ? (
									<TextField
										label={t`证书名称`}
										value={certificates}
										onChangeText={setCertificates}
										placeholder={t`例如：初级会计资格证、计算机等级证书`}
									/>
								) : null}
							</View>
							<View style={{ gap: space.s2 }}>
								<Text weight={600}>{t`技能（可多选）`}</Text>
								<Text color="ink3">{t`点选符合你的技能；没有合适选项，可以在下方补充。`}</Text>
								<View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.s2 }}>
									{presetSkills.map(({ value, label }) => {
										const checked = split(skills).includes(value);
										return (
											<Pressable
												key={value}
												accessibilityRole="checkbox"
												accessibilityLabel={label}
												accessibilityState={{ checked }}
												onPress={() => {
													setSkills((currentValue) => {
														const current = split(currentValue);
														return (
															current.includes(value) ? current.filter((skill) => skill !== value) : [...current, value]
														).join("、");
													});
												}}
												style={{
													minHeight: 44,
													paddingHorizontal: space.s3,
													justifyContent: "center",
													borderWidth: 1,
													borderColor: checked ? colors.accent : colors.line,
													borderRadius: 12,
												}}
											>
												<Text>
													{checked ? "☑" : "□"} {label}
												</Text>
											</Pressable>
										);
									})}
								</View>
								<TextField
									label={t`其他技能`}
									value={otherSkills}
									onChangeText={setOtherSkills}
									placeholder={t`例如：熟悉某个系统、平台操作；多个用顿号分隔`}
								/>
							</View>
							<View style={{ gap: space.s2 }}>
								<Text weight={600}>{t`经历补充（选填）`}</Text>
								<TextArea
									label={t`实践经历`}
									helper={t`不用按固定格式写。想想：当时要做什么？用了哪些工具或资料？你做了哪些事？最后有什么结果或收获？\n示例：在门店实习时，我协助整理商品信息，用表格核对价格和库存，发现重复记录后提醒同事复核。`}
									value={experience}
									onChangeText={setExperience}
									maxLength={1000}
									minLines={6}
									placeholder={t`写下你记得的部分，不必一次答全。`}
								/>
							</View>
							<Button
								label={t`确认内容并解读`}
								disabled={!posting.trim() || busy}
								onPress={() => prepareConfirmation("analyze")}
							/>
						</View>
					)}
					{confirm ? (
						<Card style={{ gap: space.s3 }}>
							<Text variant="title">{t`确认本次发送的内容`}</Text>
							<Text>{t`以下启事和自述将发送至当前配置的 AI 服务用于生成解读，原文及自述会保存为记录。请确认其中没有不愿分享的信息。`}</Text>
							<Text>{t`发送至：${confirm.label}`}</Text>
							<Text>
								{t`招聘启事：`}
								{confirm.posting}
							</Text>
							<Text>
								{t`专业：`}
								{confirm.profile.major}
							</Text>
							<Text>
								{t`证书：`}
								{confirm.profile.certificates.join("、")}
							</Text>
							<Text>
								{t`技能：`}
								{confirm.profile.skills.join("、")}
							</Text>
							<Text>
								{t`经历：`}
								{confirm.profile.experience}
							</Text>
							{confirm.kind === "followUp" ? (
								<Text>
									{t`问题：`}
									{confirm.question}
								</Text>
							) : null}
							<Button label={t`返回修改`} variant="secondary" onPress={() => setConfirm(null)} disabled={busy} />
							<Button
								label={t`同意并确认发送`}
								loading={busy}
								onPress={() => {
									const expectedContextVersion = readingContextVersion.current;
									const send = async (options: { context: { scope: string } }) => {
										if (confirm.kind === "analyze") {
											const result = await client.jobReadings.analyze(
												{
													posting: confirm.posting,
													profile: confirm.profile,
													consent: true,
													destination: confirm.destination,
												},
												options,
											);
											if (getAccountScope() === scope && readingContextVersion.current === expectedContextVersion) {
												const full = result.id ? await client.jobReadings.get({ id: result.id }, options) : result;
												selectReading(full);
												if (full.id && full.saveStatus === "saved") onReadingSaved?.();
											}
										} else if (confirm.id) {
											const result = await client.jobReadings.followUp(
												{ id: confirm.id, question: confirm.question, destination: confirm.destination },
												options,
											);
											if (
												getAccountScope() === scope &&
												currentReadingId.current === confirm.id &&
												readingContextVersion.current === expectedContextVersion
											) {
												setAnswerQuestion(confirm.question);
												setAnswer(result.answer);
												setConfirm(null);
											}
										}
									};
									if (confirm.kind === "followUp") void runFollowUp(confirm.id, expectedContextVersion, send);
									else void run(send);
								}}
							/>
							{confirm.kind === "followUp" && followUpBusy ? (
								<Text accessibilityRole="status">{t`正在发送追问，请稍候…`}</Text>
							) : null}
							{confirm.kind === "followUp" && followUpError ? <Banner tone="danger" message={followUpError} /> : null}
						</Card>
					) : null}
				</View>
			</KeyboardAwareScrollView>
		</View>
	);
}
