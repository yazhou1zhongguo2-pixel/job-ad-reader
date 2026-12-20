import { createLazyFileRoute } from "@tanstack/react-router";
import { PageCanvas } from "./-components/page-canvas";

export const Route = createLazyFileRoute("/builder/$resumeId/")({
	component: PageCanvas,
});
