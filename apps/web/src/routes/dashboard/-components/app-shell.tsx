import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link, useMatchRoute, useRouterState } from "@tanstack/react-router";
import { m } from "motion/react";
import { Avatar, AvatarFallback, AvatarImage } from "@reactive-resume/ui/components/avatar";
import { BrandIcon } from "@reactive-resume/ui/components/brand-icon";
import { Icon } from "@reactive-resume/ui/components/icon";
import { getInitials } from "@reactive-resume/utils/string";
import { MobileTabIndicator } from "@/components/layout/mobile-tab-indicator";
import { GuestBanner } from "@/features/auth/components/guest-banner";
import { DocumentLibraryProvider } from "@/features/documents/library-session";
import { useTheme } from "@/features/theme/provider";
import { UserDropdownMenu } from "@/features/user/dropdown-menu";
import { type JadeTabName, JadeToolArt } from "@/features/workbench/jade-art";
import { navigationMotion } from "@/features/workbench/tool-reveal";

type NavItem = {
	to:
		| "/dashboard"
		| "/dashboard/job-readings"
		| "/dashboard/resumes/"
		| "/dashboard/interview-prep"
		| "/dashboard/profile-insights"
		| "/dashboard/applications"
		| "/dashboard/product-feedback"
		| "/dashboard/my"
		| "/dashboard/settings";
	icon: JadeTabName;
	label: string;
};

function navigation() {
	return [
		{ to: "/dashboard", label: t`首页` },
		{ to: "/dashboard/job-readings", label: t`招聘解读` },
		{ to: "/dashboard/resumes/", label: t`简历` },
		{ to: "/dashboard/interview-prep", label: t`面试` },
		{ to: "/dashboard/profile-insights", label: t`经历` },
		{ to: "/dashboard/applications", label: t`看板` },
		{ to: "/dashboard/product-feedback", label: t`反馈` },
	] as const;
}

function useIsCurrent() {
	const matchRoute = useMatchRoute();
	return (to: NavItem["to"]) => Boolean(matchRoute({ to, fuzzy: to !== "/dashboard" }));
}

type AppShellProps = { children: ReactNode };

export function AppShell({ children }: AppShellProps) {
	const pathname = useRouterState({ select: (state) => state.location.pathname });
	const matchRoute = useMatchRoute();
	const detail = Boolean(matchRoute({ to: "/dashboard/applications/$applicationId/{-$tab}", fuzzy: true }));
	return (
		<div className="jade-shell" data-light-business-app="true" data-light-business-page={pathname.replace(/\/+$/, "")}>
			<a
				href="#main-content"
				className="sr-only rounded-md bg-raised px-4 py-2 text-sm focus:not-sr-only focus:absolute focus:inset-s-2 focus:top-2 focus:z-[100]"
			>
				<Trans>Skip to main content</Trans>
			</a>
			<WorkbenchHeader />
			<div id="main-content" tabIndex={-1} className="min-w-0 outline-none">
				<GuestBanner />
				<DocumentLibraryProvider>{children}</DocumentLibraryProvider>
			</div>
			{!detail && <MobileTabs />}
		</div>
	);
}

function WorkbenchHeader() {
	const isCurrent = useIsCurrent();
	const { resolvedTheme, toggleTheme } = useTheme();
	const items = navigation();
	const current = items.findIndex((item) => isCurrent(item.to));
	const home = current === 0;
	const active = items[current]?.label ?? (isCurrent("/dashboard/my") ? t`我的记录` : t`Settings`);
	const themeLabel = resolvedTheme === "dark" ? t`切换至浅色模式` : t`切换至深色模式`;
	return (
		<header className="jade-header">
			<div className="jade-frame jade-header-row">
				<Link
					className="jade-brand"
					to="/dashboard"
					{...navigationMotion(current, 0)}
					activeOptions={{ exact: true }}
					aria-label={home ? t`求职工作台` : t`返回工作台`}
				>
					<BrandIcon alt="" />
					<span className={!home ? "jade-brand-wide" : undefined}>
						<Trans>求职工作台</Trans>
					</span>
					{!home && (
						<span className="jade-brand-narrow">
							<Icon name="arrow-left" size={16} />
							<Trans>首页</Trans>
						</span>
					)}
				</Link>
				{!home && (
					<span className="jade-where">
						<span aria-hidden="true">/</span>
						{active}
					</span>
				)}
				<nav className="jade-navigation" aria-label={t`App navigation`}>
					{items.map((item, index) => (
						<Link
							to={item.to}
							key={item.to}
							{...navigationMotion(current, index)}
							data-current={current === index || undefined}
							activeOptions={{ exact: item.to === "/dashboard", includeSearch: false }}
						>
							{item.label}
							{current === index && (
								<m.span
									aria-hidden="true"
									className="jade-nav-marker"
									layoutId="jade-header-marker"
									transition={{ type: "spring", duration: 0.42, bounce: 0.12 }}
								/>
							)}
						</Link>
					))}
				</nav>
				<div className="jade-account">
					<Link
						to="/dashboard/my"
						className="jade-history"
						{...navigationMotion(current, -1)}
						aria-label={t`我的记录`}
						aria-current={isCurrent("/dashboard/my") ? "page" : undefined}
					>
						<Icon name="clock-counter-clockwise" size={18} />
						<span>
							<Trans>我的记录</Trans>
						</span>
					</Link>
					<button
						type="button"
						className="jade-theme"
						title={themeLabel}
						aria-label={themeLabel}
						onClick={() => toggleTheme({ playSound: false })}
					>
						<Icon name={resolvedTheme === "dark" ? "sun" : "moon"} size={20} />
					</button>
					<UserDropdownMenu>
						{({ session }) => (
							<button type="button" className="jade-account-menu" aria-label={t`账号与设置`} title={session.user.name}>
								<Avatar className="size-9 rounded-full">
									<AvatarImage src={session.user.image ?? undefined} />
									<AvatarFallback className="bg-accent-soft font-semibold text-accent-text">
										{getInitials(session.user.name)}
									</AvatarFallback>
								</Avatar>
							</button>
						)}
					</UserDropdownMenu>
				</div>
			</div>
		</header>
	);
}

/** Phones: home, job reading, resume and the owner's personal workspace. */
function MobileTabs() {
	const isCurrent = useIsCurrent();
	const tabs: NavItem[] = [
		{ to: "/dashboard", icon: "home", label: t`Home` },
		{ to: "/dashboard/job-readings", icon: "reading", label: t`Job reading` },
		{ to: "/dashboard/resumes/", icon: "resume", label: t`Resume` },
		{ to: "/dashboard/my", icon: "my", label: t`My` },
	];

	const current = tabs.findIndex((tab) => isCurrent(tab.to));
	const link = ({ to, icon, label }: (typeof tabs)[number], index: number) => {
		return (
			<Link
				key={to}
				to={to}
				data-current={current === index || undefined}
				activeOptions={{ exact: to === "/dashboard", includeSearch: false }}
				{...navigationMotion(current, index)}
				className="relative flex min-h-16 flex-col items-center justify-center transition-[scale] duration-quick ease-enter active:scale-[0.97]"
			>
				{current === index && <MobileTabIndicator />}
				<JadeToolArt name={icon} className="jade-tab-art" />
				<span className="jade-tab-label">{label}</span>
			</Link>
		);
	};

	return (
		<nav
			aria-label={t`手机底部导航`}
			className="jade-tabs sticky bottom-0 z-30 grid grid-cols-4 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
		>
			{tabs.map(link)}
		</nav>
	);
}
