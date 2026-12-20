import { useLingui } from "@lingui/react/macro";
import { useNetworkState } from "expo-network";
import { Tabs } from "expo-router/tabs";
import { View } from "react-native";
import {
	SafeAreaInsetsContext,
	SafeAreaProvider,
	SafeAreaView,
	useSafeAreaInsets,
} from "react-native-safe-area-context";
import { AppStrip, BannerAbove } from "@/shell/app-banner";
import { AppSidebar, PhoneTabBar } from "@/shell/app-tabs";
import { useIsTablet } from "@/shell/use-is-tablet";
import { useReducedMotion, useTheme } from "@/ui";
import { KeyboardFrame } from "@/ui/keyboard";

/** Four destinations: workbench home, job reading, resumes and the personal workspace. */
export default function TabsLayout() {
	const { t } = useLingui();
	const tablet = useIsTablet();
	const insets = useSafeAreaInsets();
	const network = useNetworkState();
	const offline = network.isConnected === false || network.isInternetReachable === false;
	const { colors, motion } = useTheme();
	const reduced = useReducedMotion();
	return (
		<View style={{ flex: 1, backgroundColor: colors.bg }}>
			{offline ? (
				<View style={{ paddingTop: insets.top, paddingStart: insets.left, paddingEnd: insets.right }}>
					<AppStrip
						tone="info"
						icon="cloud-slash"
						message={t`Offline. Edits are saved on this device and sync when you reconnect.`}
					/>
				</View>
			) : null}
			{/* Under a banner the status bar is already cleared, so the tabs' headers must not pad it again. */}
			<SafeAreaInsetsContext value={offline ? { ...insets, top: 0 } : insets}>
				<BannerAbove value={offline}>
					<KeyboardFrame behavior="padding" automaticOffset style={{ flex: 1 }}>
						<SafeAreaView edges={["left", "right"]} style={{ flex: 1 }}>
							<SafeAreaProvider>
								<Tabs
									tabBar={(props) => (tablet ? <AppSidebar {...props} /> : <PhoneTabBar {...props} />)}
									screenOptions={{
										// Owner asked for a swipe between tabs; reduced motion keeps a short crossfade.
										animation: reduced ? "fade" : "shift",
										transitionSpec: {
											animation: "timing",
											config: { duration: reduced ? motion.d1 : 220, easing: motion.ease },
										},
										headerShown: false,
										tabBarPosition: tablet ? "left" : "bottom",
									}}
								>
									<Tabs.Screen name="home" options={{ title: t`Home` }} />
									<Tabs.Screen name="reading" options={{ title: t`Job reading` }} />
									<Tabs.Screen name="documents" options={{ title: t`Resume` }} />
									<Tabs.Screen name="my" options={{ title: t`我的` }} />
									<Tabs.Screen name="all" options={{ href: null }} />
									<Tabs.Screen name="index" options={{ href: null }} />
									<Tabs.Screen name="applications" options={{ href: null }} />
									<Tabs.Screen name="career" options={{ href: null }} />
									<Tabs.Screen name="settings" options={{ href: null }} />
									<Tabs.Screen name="create" options={{ href: null }} />
									<Tabs.Screen name="interview-prep" options={{ href: null }} />
									<Tabs.Screen name="profile-insights" options={{ href: null }} />
									<Tabs.Screen name="product-feedback" options={{ href: null }} />
								</Tabs>
							</SafeAreaProvider>
						</SafeAreaView>
					</KeyboardFrame>
				</BannerAbove>
			</SafeAreaInsetsContext>
		</View>
	);
}
