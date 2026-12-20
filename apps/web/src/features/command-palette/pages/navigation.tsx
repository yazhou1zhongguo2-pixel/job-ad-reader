import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { CommandItem } from "@reactive-resume/ui/components/command";
import { Icon } from "@reactive-resume/ui/components/icon";
import { useCommandPaletteStore } from "../store";
import { BaseCommandGroup } from "./base";

export function NavigationCommandGroup() {
	const navigate = useNavigate();
	const { session } = useRouteContext({ strict: false });
	const reset = useCommandPaletteStore((state) => state.reset);
	const pushPage = useCommandPaletteStore((state) => state.pushPage);

	const onNavigate = async (path: string) => {
		await navigate({ to: path });
		reset();
	};

	return (
		<>
			<BaseCommandGroup heading={<Trans>Go to…</Trans>}>
				<CommandItem
					disabled={!session}
					keywords={[t`Home`, t`Dashboard`, t`Workbench`]}
					value="navigation.workbench"
					onSelect={() => onNavigate("/dashboard")}
				>
					<Icon name="house" size={16} />
					{t`求职工作台`}
				</CommandItem>
				<CommandItem
					disabled={!session}
					keywords={[t`Job reading`, t`Recruitment`, t`Job posting`]}
					value="navigation.job-readings"
					onSelect={() => onNavigate("/dashboard/job-readings")}
				>
					<Icon name="clipboard-text" size={16} />
					{t`招聘启事解读`}
				</CommandItem>
				<CommandItem
					disabled={!session}
					keywords={[t`Resumes`, t`Resume`, t`CV`]}
					value="navigation.resumes"
					onSelect={() => onNavigate("/dashboard/resumes/")}
				>
					<Icon name="file-text" size={16} />
					{t`简历制作`}
				</CommandItem>
				<CommandItem
					disabled={!session}
					keywords={[t`Interview preparation`, t`Practice questions`]}
					value="navigation.interview-prep"
					onSelect={() => onNavigate("/dashboard/interview-prep")}
				>
					<Icon name="chat-centered-text" size={16} />
					{t`面试准备`}
				</CommandItem>
				<CommandItem
					disabled={!session}
					keywords={[t`Facts`, t`Experience`, t`Strengths`]}
					value="navigation.profile-insights"
					onSelect={() => onNavigate("/dashboard/profile-insights")}
				>
					<Icon name="user-sound" size={16} />
					{t`个人经历与优势`}
				</CommandItem>
				<CommandItem
					disabled={!session}
					keywords={[t`Applications`, t`Jobs`, t`Job board`]}
					value="navigation.applications"
					onSelect={() => onNavigate("/dashboard/applications")}
				>
					<Icon name="kanban" size={16} />
					{t`求职看板`}
				</CommandItem>
				<CommandItem
					disabled={!session}
					keywords={[t`Feedback`, t`Suggestions`]}
					value="navigation.product-feedback"
					onSelect={() => onNavigate("/dashboard/product-feedback")}
				>
					<Icon name="chat-text" size={16} />
					{t`用户反馈`}
				</CommandItem>

				<CommandItem
					disabled={!session}
					keywords={[t`Save job`, t`New application`, t`Add application`, t`Job`]}
					value="navigation.applications.new"
					onSelect={async () => {
						await navigate({ to: "/dashboard/applications", search: { create: true } });
						reset();
					}}
				>
					<Icon name="plus" size={16} />
					<Trans>Save job</Trans>
				</CommandItem>

				<CommandItem
					disabled={!session}
					keywords={[t`Settings`]}
					value="navigation.settings"
					onSelect={() => pushPage("settings")}
				>
					<Icon name="gear-six" size={16} />
					<Trans>Settings</Trans>
				</CommandItem>
			</BaseCommandGroup>

			<BaseCommandGroup page="settings" heading={<Trans>Settings</Trans>}>
				<CommandItem
					keywords={[
						t`Name`,
						t`Username`,
						t`Photo`,
						t`Account`,
						t`Password`,
						t`Two-step verification`,
						t`Passkeys`,
						t`Export data`,
						t`Delete account`,
					]}
					value="navigation.settings.account"
					onSelect={() => onNavigate("/dashboard/settings/account")}
				>
					<Icon name="user-circle" size={16} />
					<Trans>Account</Trans>
				</CommandItem>

				<CommandItem
					keywords={[t`Profile`, t`Application email`, t`References`, t`Requested salary`]}
					value="navigation.settings.profile"
					onSelect={() => onNavigate("/dashboard/settings/profile")}
				>
					<Icon name="clipboard-text" size={16} />
					<Trans>Profile</Trans>
				</CommandItem>

				<CommandItem
					keywords={[t`Preferences`, t`Theme`, t`Language`]}
					value="navigation.settings.preferences"
					onSelect={() => onNavigate("/dashboard/settings/preferences")}
				>
					<Icon name="gear-six" size={16} />
					<Trans>Preferences</Trans>
				</CommandItem>

				<CommandItem
					keywords={[t`AI & developer`, t`AI providers`, t`API keys`, t`MCP`, t`Integrations`]}
					value="navigation.settings.ai"
					onSelect={() => onNavigate("/dashboard/settings/ai")}
				>
					<Icon name="key" size={16} />
					<Trans>AI & developer</Trans>
				</CommandItem>
			</BaseCommandGroup>
		</>
	);
}
