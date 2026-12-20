import { ProfileInsightsPanel } from "./panel";
import { useFacts } from "@/features/workspace/hooks";
import { Button, Screen, Text, useTheme } from "@/ui";

export function StandaloneProfileInsightsScreen() {
	const facts = useFacts(null);
	const { space, size } = useTheme();
	return (
		<Screen contentStyle={{ width: "100%", maxWidth: size.formSheet, alignSelf: "center", gap: space.s4 }}>
			<Text variant="heading" weight={700}>
				个人资料与优势画像
			</Text>
			<Text color="ink3">
				先检查你保存的事实，再选择要用于画像的内容。预览会显示实际发送的材料和 AI
				服务；确认后才会生成，可以保存并重新打开。
			</Text>
			{facts.isPending ? <Text color="ink3">正在读取已保存的事实…</Text> : null}
			{facts.isError ? (
				<>
					<Text color="danger">暂时无法读取事实。</Text>
					<Button label="重试" onPress={() => void facts.refetch()} />
				</>
			) : null}
			{facts.data ? <ProfileInsightsPanel facts={facts.data} /> : null}
		</Screen>
	);
}
