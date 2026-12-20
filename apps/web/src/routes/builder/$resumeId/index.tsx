import { createFileRoute } from "@tanstack/react-router";
import { PagePlaceholder } from "./-components/editor-pending";

export const Route = createFileRoute("/builder/$resumeId/")({
	pendingComponent: PagePlaceholder,
});
