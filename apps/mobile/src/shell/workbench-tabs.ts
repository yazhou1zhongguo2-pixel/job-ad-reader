const visibleTabs = new Set(["home", "reading", "documents", "my"]);

/** Only a visible destination is selected; the personal workspace does not claim feature pages. */
export function workbenchTabForRoute(routeName: string | undefined) {
	if (routeName && visibleTabs.has(routeName)) return routeName;
	return undefined;
}
