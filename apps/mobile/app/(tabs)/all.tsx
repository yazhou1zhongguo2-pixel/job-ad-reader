import { Redirect } from "expo-router";

/** Keep old links working after All features moves into the workbench home. */
export default function LegacyAllFeaturesRedirect() {
	return <Redirect href="/(tabs)/home" />;
}
