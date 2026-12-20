import type { EditorMode } from "@/features/resume/editor/store";
import { t } from "@lingui/core/macro";
import { lazy, Suspense } from "react";
import { Skeleton } from "@reactive-resume/ui/components/skeleton";
import { CheckPanel } from "@/features/resume/editor/check/check-panel";
import { OfflineBanner } from "@/features/resume/editor/save-status";
import { useEditorStore } from "@/features/resume/editor/store";
import { selectionFromPanelElement } from "@/features/resume/editor/write/reveal";
import { WritePanel } from "@/features/resume/editor/write/write-panel";

// Design carries the font list and icon search: it loads once the editor is idle, or when first opened.
const loadDesignPanel = () => import("./design-panel");
const loadSharePanel = () => import("@/features/resume/share/share-panel");
export const DesignPanel = lazy(() => loadDesignPanel().then(({ DesignPanel }) => ({ default: DesignPanel })));
export const DesignSheet = lazy(() => loadDesignPanel().then(({ DesignSheet }) => ({ default: DesignSheet })));
const SharePanel = lazy(() => loadSharePanel().then(({ SharePanel }) => ({ default: SharePanel })));

export const preloadDesignPanel = () => void loadDesignPanel();

export function PanelLoading() {
	return (
		<div role="status" aria-label={t`Loading`} className="grid content-start gap-3 p-4">
			<Skeleton className="h-8 w-2/3" />
			<Skeleton className="h-24" />
			<Skeleton className="h-24" />
		</div>
	);
}

function WriteMode() {
	return (
		// Focus events bubble here from every field; the handler only reads where focus landed.
		// oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- not an interactive element, see above.
		<div
			onFocus={(event) => {
				// Fields only: buttons (an entry's title, the chevrons) change the selection themselves.
				if (!event.target.matches("input, textarea, select, [contenteditable='true']")) return;
				const selection = selectionFromPanelElement(event.target);
				if (selection) useEditorStore.setState({ selection });
			}}
		>
			<WritePanel />
		</div>
	);
}

export function ModePanel({ mode }: { mode: EditorMode }) {
	return (
		<>
			<OfflineBanner className="mx-4 mt-4 w-auto" />
			{mode === "design" ? (
				<Suspense fallback={<PanelLoading />}>
					<DesignPanel />
				</Suspense>
			) : mode === "check" ? (
				<CheckPanel />
			) : mode === "share" ? (
				<Suspense fallback={<PanelLoading />}>
					<SharePanel />
				</Suspense>
			) : (
				<WriteMode />
			)}
		</>
	);
}
