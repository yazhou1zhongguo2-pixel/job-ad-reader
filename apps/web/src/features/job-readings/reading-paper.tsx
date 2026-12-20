import type { BlockItem, Reading } from "./client";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { type Ref, Fragment, useId, useMemo, useState } from "react";
import { Icon } from "@reactive-resume/ui/components/icon";
import { uniqueQuoteOffset } from "./evidence";

type Annotation = { start: number; end: number; quote: string; item: BlockItem };

// Leave both the source and the five complete sections intact. A short annotation is
// an additional route into the reading, only where we can locate a unique literal quote.
export function getAnnotations(posting: string, blocks: Reading["blocks"]) {
	const quotes: Annotation[] = [];
	for (const item of Object.values(blocks).flat()) {
		const quote = item.quote?.trim();
		if (!quote || !item.detail?.trim()) continue;
		const start = uniqueQuoteOffset(posting, quote);
		if (start < 0) continue;
		const end = start + quote.length;
		if (quotes.some((other) => start < other.end && other.start < end)) continue;
		quotes.push({ start, end, quote, item });
	}
	return quotes.sort((a, b) => a.start - b.start);
}

type ReadingPaperProps = {
	paperRef?: Ref<HTMLElement>;
	posting: string;
	blocks: Reading["blocks"];
	application: Reading["application"];
};

export function ReadingPaper({ posting, blocks, application, paperRef }: ReadingPaperProps) {
	const annotations = useMemo(() => getAnnotations(posting, blocks), [posting, blocks]);
	const [index, setIndex] = useState(0);
	const detailId = useId();
	const active = annotations[index];
	return (
		<section className="jade-card jade-paper" tabIndex={-1} ref={paperRef} aria-label={t`招聘原文`}>
			<div className="jade-kicker">
				<Icon name="book-open-text" size={18} />
				<Trans>招聘原文</Trans>
			</div>
			{application?.role && <h2>{application.role}</h2>}
			{application?.company && <p className="jade-meta">{application.company}</p>}
			{active && (
				<small>
					<Icon name="info" size={16} />
					<Trans>点选画线的词句，查看对应的解释。</Trans>
				</small>
			)}
			<div className="jade-original">
				{annotations.map(({ start, quote }, i) => (
					<Fragment key={start}>
						{posting.slice(annotations[i - 1]?.end ?? 0, start)}
						<button
							type="button"
							aria-pressed={index === i}
							aria-controls={detailId}
							className="jade-phrase"
							onClick={() => setIndex(i)}
						>
							{quote}
						</button>
					</Fragment>
				))}
				{posting.slice(annotations.at(-1)?.end ?? 0)}
			</div>
			{active && (
				<div className="jade-answer" role="status" id={detailId}>
					<h3>{active.item.title}</h3>
					<p>{active.item.detail}</p>
				</div>
			)}
		</section>
	);
}
