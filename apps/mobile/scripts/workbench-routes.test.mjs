// Ensure the retired mobile ATS checker opens the workbench instead of a feature outside the current scope.
import assert from "node:assert/strict";
import { load } from "./harness.mjs";

const redirect = "Redirect";
const jsx = {
	jsx: (type, props) => ({ type, props }),
	jsxs: (type, props) => ({ type, props }),
};
const jsxMocks = { "react/jsx-runtime": jsx };
const { default: LegacyAtsCheckerRoute } = load("../app/ats-checker.tsx", {
	"expo-router": { Redirect: redirect },
	...jsxMocks,
});

const atsRoute = LegacyAtsCheckerRoute();
assert.equal(atsRoute.type, redirect);
assert.equal(atsRoute.props.href, "/(tabs)/all");

const { default: LegacyCareerLayout } = load("../app/(tabs)/career/_layout.tsx", {
	"expo-router": { Redirect: redirect },
	...jsxMocks,
});
const careerRoute = LegacyCareerLayout();
assert.equal(careerRoute.type, redirect);
assert.equal(careerRoute.props.href, "/(tabs)/all");

for (const context of ["letters", undefined]) {
	const { default: NewScreen } = load("../app/new.tsx", {
		"expo-router": { Redirect: redirect, useLocalSearchParams: () => ({ context }) },
		"react-native-safe-area-context": { SafeAreaProvider: "SafeAreaProvider" },
		"@/features/documents/new-document": { NewDocument: "NewDocument" },
		...jsxMocks,
	});
	const route = NewScreen();
	if (context === "letters") {
		assert.equal(route.type, redirect);
		assert.equal(route.props.href, "/(tabs)/all");
	} else {
		assert.equal(route.type, "SafeAreaProvider", "generic new-document route stays available for resume creation");
		assert.equal(route.props.children.type, "NewDocument");
	}
}

console.log(
	"PASS legacy mobile ATS, Career and letter-create entry routes return to the workbench; resume creation remains available",
);
