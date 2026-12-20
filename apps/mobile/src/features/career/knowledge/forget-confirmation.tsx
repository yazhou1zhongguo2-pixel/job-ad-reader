import { useLingui } from "@lingui/react/macro";
import { ConfirmDialog } from "@/ui";

export function ForgetFactConfirmation({
	open,
	onConfirm,
	onCancel,
}: {
	open: boolean;
	onConfirm: () => void;
	onCancel: () => void;
}) {
	const { t } = useLingui();
	return (
		<ConfirmDialog
			open={open}
			title={t`Forget this fact?`}
			message={t`Forgetting permanently removes this fact. Any saved strengths profile that cites it will also be deleted with its saved fact snapshot. Editing a fact or excluding it from future use does not delete saved profiles.`}
			confirmLabel={t`Forget fact and dependent profiles`}
			destructive
			onConfirm={onConfirm}
			onCancel={onCancel}
		/>
	);
}
