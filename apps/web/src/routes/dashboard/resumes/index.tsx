import type { DocumentsSearch } from "@/features/documents/documents-page";
import { t } from "@lingui/core/macro";
import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef } from "react";
import z from "zod";
import { templateSchema } from "@reactive-resume/schema/templates";
import { DocumentsPage } from "@/features/documents/documents-page";
import { useStartDocument } from "@/features/documents/use-start-document";
import { getPageTitle } from "@/libs/seo";

const defaults = { q: "", tags: [], public: false, sort: "edited" } satisfies Pick<
	DocumentsSearch,
	"q" | "tags" | "public" | "sort"
>;

export const Route = createFileRoute("/dashboard/resumes/")({
	head: () => ({ meta: [{ title: getPageTitle(t`Resumes`) }] }),
	validateSearch: z.object({
		q: z
			.string()
			.transform((value) => value.slice(0, 500))
			.default("")
			.catch(""),
		tags: z
			.array(z.string())
			.transform((tags) => [...new Set(tags.filter(Boolean).map((tag) => tag.slice(0, 40)))].slice(0, 20))
			.default([])
			.catch([]),
		public: z.boolean().default(false).catch(false),
		sort: z
			.enum(["edited", "name", "created", "lastUpdatedAt", "createdAt"])
			.transform((sort) => (sort === "lastUpdatedAt" ? "edited" : sort === "createdAt" ? "created" : sort))
			.default("edited")
			.catch("edited"),
		view: z.enum(["grid", "compact", "list"]).optional().catch(undefined),
		new: z.literal("resume").optional().catch(undefined),
		template: templateSchema.optional().catch(undefined),
	}),
	search: { middlewares: [stripSearchParams(defaults)] },
	component: RouteComponent,
});

export function RouteComponent() {
	const search = Route.useSearch();
	const navigate = Route.useNavigate();
	const { startBlank } = useStartDocument();
	const started = useRef(false);
	const requested = search.new === "resume" || search.template !== undefined;
	const startRequested = useEffectEvent(async (template: typeof search.template) => {
		const withoutIntent = (previous: typeof search) => ({ ...previous, new: undefined, template: undefined });
		void navigate({ search: withoutIntent, replace: true });
		if (await startBlank(template)) return;
		void navigate({ search: (previous: typeof search) => ({ ...previous, new: "resume", template }), replace: true });
	});
	useEffect(() => {
		if (!requested || started.current) return;
		started.current = true;
		void startRequested(search.template);
	}, [requested, search.template]);
	const documentsSearch: DocumentsSearch = {
		type: "resume",
		q: search.q,
		tags: search.tags,
		public: search.public,
		sort: search.sort,
		...(search.view === "list" ? { view: "list" as const } : search.view ? { view: "grid" as const } : {}),
	};
	return (
		<DocumentsPage
			search={documentsSearch}
			resumeOnly
			onSearchChange={(patch) =>
				void navigate({
					resetScroll: false,
					search: (previous: typeof search) => ({
						...previous,
						q: patch.q ?? previous.q,
						tags: patch.tags ?? previous.tags,
						public: patch.public ?? previous.public,
						sort: patch.sort ?? previous.sort,
						view: patch.view === "list" ? "list" : patch.view === "grid" ? "grid" : previous.view,
					}),
					replace: true,
				})
			}
		/>
	);
}
