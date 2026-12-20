import type { DocumentSummary } from "./filter";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { NativeSelect } from "@reactive-resume/ui/components/native-select";
import { ResumeThumbnail } from "./resume-thumbnail";

type ResumeLibraryPreviewProps = {
	resumes: readonly DocumentSummary[];
	onOpen: (resume: DocumentSummary) => void;
};

/** The library's preview stays tied to a real saved resume; opening the editor remains an explicit separate action. */
export function ResumeLibraryPreview({ resumes, onOpen }: ResumeLibraryPreviewProps) {
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const selected = resumes.find((resume) => resume.id === selectedId) ?? resumes[0];

	if (!selected) return null;

	return (
		<aside className="lb-resume-library-preview" aria-labelledby="resume-library-preview-title">
			<div className="lb-resume-library-preview__heading">
				<p className="lb-eyebrow">
					<Trans>材料预览</Trans>
				</p>
				<h2 id="resume-library-preview-title">
					<Trans>简历预览</Trans>
				</h2>
				<p>
					<Trans>先查看简历首页，再继续编辑。</Trans>
				</p>
			</div>

			{resumes.length > 1 && (
				<NativeSelect
					aria-label={t`选择要预览的简历`}
					value={selected.id}
					onChange={(event) => setSelectedId(event.target.value)}
				>
					{resumes.map((resume) => (
						<option key={resume.id} value={resume.id}>
							{resume.name}
						</option>
					))}
				</NativeSelect>
			)}

			<div className="lb-resume-library-preview__paper" role="img" aria-label={t`简历首页预览图`}>
				<ResumeThumbnail resume={selected} />
			</div>

			<div className="lb-resume-library-preview__details">
				<strong dir="auto">{selected.name}</strong>
				{selected.application && <span dir="auto">{selected.application.company}</span>}
			</div>

			<Button className="w-full" onClick={() => onOpen(selected)}>
				<Trans>继续编辑</Trans>
			</Button>
		</aside>
	);
}
