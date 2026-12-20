import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useId, useRef, useState } from "react";
import { Icon } from "@reactive-resume/ui/components/icon";
import { EvidenceText } from "@/features/job-readings/evidence";

type PracticeProps = {
	posting: string;
	questions: readonly { question: string; evidenceQuote: string; approach: string; topic?: string }[];
	initialIndex?: number;
	sample?: boolean;
};

export function InterviewPractice({ posting, questions, initialIndex = 0, sample = false }: PracticeProps) {
	const [index, setIndex] = useState(questions[initialIndex] ? initialIndex : 0);
	const [showSource, setShowSource] = useState(false);
	const [showApproach, setShowApproach] = useState(false);
	const title = useRef<HTMLHeadingElement>(null);
	const id = useId();
	const current = questions[index];
	if (!current)
		return (
			<p role="status">
				<Trans>暂时没有可练习的题目。</Trans>
			</p>
		);
	const select = (next: number) => {
		if (!questions[next] || next === index) return;
		setShowApproach(false);
		setIndex(next);
		requestAnimationFrame(() => {
			title.current?.focus({ preventScroll: true });
			title.current?.scrollIntoView?.({ block: "nearest" });
		});
	};
	return (
		<section className="jade-practice" data-lb-questions aria-label={t`模拟面试题`}>
			<div className="jade-card jade-quiz">
				<div className="jade-quiz-head">
					<span>
						<Icon name="chat-centered-text" size={19} />
						<Trans>本岗位练习</Trans>
					</span>
					<span>
						<b>{String(index + 1).padStart(2, "0")}</b> / {String(questions.length).padStart(2, "0")}
					</span>
				</div>
				<h2 tabIndex={-1} ref={title} className="jade-question">
					<span className="sr-only">
						<Trans>模拟题 {index + 1}：</Trans>
					</span>
					{current.question}
				</h2>
				<blockquote className="jade-excerpt">
					<span>
						<Trans>岗位原文依据</Trans>
					</span>
					<strong>{current.evidenceQuote}</strong>
				</blockquote>
				{posting && (
					<>
						<button
							type="button"
							aria-controls={id + "-source"}
							aria-expanded={showSource}
							onClick={() => setShowSource(!showSource)}
							className="jade-text-action"
						>
							<Icon name="book-open-text" size={17} />
							{showSource ? t`收起招聘原文` : t`对照招聘原文`}
						</button>
						<div hidden={!showSource} id={id + "-source"} className="jade-source-copy">
							<EvidenceText posting={posting} quote={current.evidenceQuote} />
						</div>
					</>
				)}
				<div className="jade-hint">
					<p>
						<Trans>先用自己的经历试着回答。想不起来时，可以打开下面的提示。</Trans>
					</p>
					<button
						type="button"
						aria-controls={id + "-hint"}
						aria-expanded={showApproach}
						className="jade-text-action"
						onClick={() => setShowApproach(!showApproach)}
					>
						<Icon name="highlighter" size={18} />
						{showApproach ? t`收起回答思路` : t`查看回答思路`}
					</button>
					<div id={id + "-hint"} className="jade-source-copy" hidden={!showApproach}>
						{current.approach}
					</div>
				</div>
				<div className="jade-quiz-actions">
					<button
						type="button"
						className="jade-action jade-secondary"
						disabled={index === 0}
						onClick={() => select(index - 1)}
					>
						<Icon name="arrow-left" size={16} />
						<Trans>上一题</Trans>
					</button>
					<button
						type="button"
						className="jade-action"
						disabled={index + 1 >= questions.length}
						onClick={() => select(index + 1)}
					>
						<Trans>下一题</Trans>
						<Icon name="arrow-right" size={16} />
					</button>
				</div>
			</div>
			<aside className="jade-card jade-contents">
				<h3>
					<Trans>练习目录</Trans>
					<small>
						<Trans>共 {questions.length} 题</Trans>
					</small>
				</h3>
				{questions.map((q, i) => (
					<button
						key={q.question + i}
						type="button"
						aria-current={i === index ? "step" : undefined}
						onClick={() => select(i)}
					>
						<small>{String(i + 1).padStart(2, "0")}</small>
						<span>{q.topic || q.question}</span>
						<Icon name={index === i ? "chat-centered-text" : "caret-right"} size={16} />
					</button>
				))}
				<div className="jade-about">
					{sample ? (
						<Trans>你正在练习示例题。切换题目、查看原文或提示都不会写入个人记录。</Trans>
					) : (
						<>
							<Trans>从招聘原句出发，想一想哪段真实经历能说明你的做法。</Trans>{" "}
							<a className="jade-text-action" href="/dashboard/profile-insights">
								<Trans>找一找我的经历</Trans>
								<Icon name="arrow-right" size={16} />
							</a>
						</>
					)}
				</div>
			</aside>
		</section>
	);
}
