import { t } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { Card, Icon, Screen, Text, useTheme } from "@/ui";

const items = [
	{
		href: "/(tabs)/reading" as const,
		icon: "clipboard-text" as const,
		title: t`招聘启事解读`,
		description: t`看清岗位要求、条件差距和需要进一步确认的内容。`,
	},
	{
		href: "/(tabs)/documents" as const,
		icon: "file-text" as const,
		title: t`简历制作`,
		description: t`创建、编辑和导出简历，按需查看 AI 修改建议。`,
	},
	{
		href: "/(tabs)/interview-prep" as const,
		icon: "chat-centered-text" as const,
		title: t`面试准备`,
		description: t`根据已保存的招聘启事生成练习题和回答思路。`,
	},
	{
		href: "/(tabs)/profile-insights" as const,
		icon: "user-sound" as const,
		title: t`个人经历与优势`,
		description: t`整理真实经历和证据，再生成可核对的表达草稿。`,
	},
	{
		href: "/applications/board" as const,
		icon: "kanban" as const,
		title: t`求职看板`,
		description: t`记录岗位进度、下一步安排和需要跟进的事项。`,
	},
	{
		href: "/(tabs)/product-feedback" as const,
		icon: "chat-text" as const,
		title: t`用户反馈`,
		description: t`告诉我们哪些内容难懂、哪里需要改进。`,
	},
] as const;

export function WorkbenchHomeScreen({ allFeatures = false }: { allFeatures?: boolean }) {
	const router = useRouter();
	const { t } = useLingui();
	const { space, colors } = useTheme();
	return (
		<Screen contentStyle={{ width: "100%", maxWidth: 760, alignSelf: "center", gap: space.s4 }}>
			<View style={{ gap: space.s1 }}>
				<Text variant="title">{allFeatures ? t`全部功能` : t`求职工作台`}</Text>
				<Text color="ink3">
					{allFeatures ? t`选择要继续的求职任务。` : t`从一份招聘启事开始，也可以直接打开你需要的工具。`}
				</Text>
			</View>
			{items.map((item) => (
				<Card
					key={item.href}
					onPress={() => router.push(item.href)}
					accessibilityLabel={`${item.title}。${item.description}`}
				>
					<View style={{ flexDirection: "row", alignItems: "flex-start", gap: space.s3 }}>
						<Icon name={item.icon} size={24} color={colors.accentText} />
						<View style={{ flex: 1, gap: space.s1 }}>
							<Text weight={600}>{item.title}</Text>
							<Text color="ink3">{item.description}</Text>
						</View>
						<Icon name="caret-right" size={20} color={colors.ink3} />
					</View>
				</Card>
			))}
			{!allFeatures ? (
				<Text variant="caption" color="ink3">
					<Trans>AI 内容是供你核对的草稿。涉及岗位要求时，请以招聘方原文为准。</Trans>
				</Text>
			) : (
				<Card onPress={() => router.push("/(tabs)/settings/ai")} accessibilityLabel={t`AI 服务与账户设置`}>
					<View style={{ flexDirection: "row", alignItems: "center", gap: space.s3 }}>
						<Icon name="gear-six" size={22} color={colors.ink2} />
						<Text weight={600}>{t`AI 服务与账户设置`}</Text>
					</View>
				</Card>
			)}
		</Screen>
	);
}
