import { Redirect, useLocalSearchParams } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { NewDocument } from "@/features/documents/new-document";

export default function NewScreen() {
	const { context } = useLocalSearchParams<{ context?: string }>();
	if (context === "letters") return <Redirect href="/(tabs)/all" />;

	return (
		<SafeAreaProvider>
			<NewDocument allowLetters={false} />
		</SafeAreaProvider>
	);
}
