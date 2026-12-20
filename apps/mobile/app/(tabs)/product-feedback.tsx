import { Trans, useLingui } from "@lingui/react/macro";
import { Stack } from "expo-router";
import { ProductFeedbackPanel } from "@/features/product-feedback/panel";
import { Screen, Text, useTheme } from "@/ui";

export default function ProductFeedbackScreen() {
	const { t } = useLingui();
	const { space } = useTheme();
	return (
		<Screen>
			<Stack.Screen options={{ title: t`Product feedback` }} />
			<Text variant="title" style={{ marginBottom: space.s2 }}>
				<Trans>Help improve the job reading experience</Trans>
			</Text>
			<ProductFeedbackPanel initiallyOpen />
		</Screen>
	);
}
