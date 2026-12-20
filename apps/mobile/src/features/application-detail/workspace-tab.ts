import type { Application } from "@/features/applications/types";
import type { WorkspaceTab } from "@reactive-resume/schema/career";

const DAY_MS = 86_400_000;

/** Mobile default tab for a stage: offers use Messages; interviews can open Debrief for one day after they end. */
export function workspaceTabFor(application: Application, now = new Date()): WorkspaceTab {
	switch (application.status) {
		case "saved":
		case "applied":
			return "apply";
		case "screening":
		case "interview": {
			const ends = application.activity
				.filter((entry) => entry.type === "interview")
				.map((entry) => new Date(entry.at).getTime() + entry.durationMinutes * 60_000);
			const upcoming = ends.some((end) => end >= now.getTime());
			const justEnded = ends.some((end) => end < now.getTime() && now.getTime() - end < DAY_MS);
			return !upcoming && justEnded ? "debrief" : "prepare";
		}
		case "offer":
			return "messages";
		case "closed":
			return "saved";
	}
}
