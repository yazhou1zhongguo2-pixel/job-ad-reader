import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link, useRouteContext } from "@tanstack/react-router";
import { useState } from "react";
import { Icon } from "@reactive-resume/ui/components/icon";
import { JadePen, JadeSwash, JadeToolArt, JadeTrails } from "./jade-art";
import { sampleTopics, topicIds, type Topic } from "./sample";
import { homeReveal } from "./tool-reveal";
import { useRecentWork } from "./use-recent-work";

function FeatureCards() {
	const features = [
		{
			to: "/dashboard/job-readings",
			icon: "reading",
			title: t`招聘启事解读`,
			short: t`启事解读`,
			description: t`区分硬性条件和加分项`,
		},
		{
			to: "/dashboard/resumes/",
			icon: "resume",
			title: t`简历制作`,
			short: t`简历制作`,
			description: t`整理经历，检查岗位匹配`,
		},
		{
			to: "/dashboard/interview-prep",
			icon: "interview",
			title: t`面试准备`,
			short: t`面试准备`,
			description: t`对照岗位要求练习回答`,
		},
		{
			to: "/dashboard/profile-insights",
			icon: "facts",
			title: t`个人经历与优势`,
			short: t`经历与优势`,
			description: t`从经历中找到优势和证据`,
		},
		{
			to: "/dashboard/applications",
			icon: "board",
			title: t`求职看板`,
			short: t`求职看板`,
			description: t`跟进投递与面试安排`,
		},
		{
			to: "/dashboard/product-feedback",
			icon: "feedback",
			title: t`用户反馈`,
			short: t`用户反馈`,
			description: t`说说还有哪里不够清楚`,
		},
	] as const;
	return (
		<nav className="jade-tools" aria-labelledby="workbench-tools">
			{features.map((item) => (
				<Link to={item.to} key={item.to} aria-label={item.title} className="jade-tool" {...homeReveal}>
					<span className="jade-tool-icon">
						<JadeToolArt name={item.icon} />
					</span>
					<span>
						<strong className="jade-long">{item.title}</strong>
						<strong className="jade-short">{item.short}</strong>
						<small>{item.description}</small>
					</span>
					<Icon name="arrow-up-right" size={18} className="jade-corner" />
				</Link>
			))}
		</nav>
	);
}

type RecentProps = { work: ReturnType<typeof useRecentWork> };

function HomeCover({ work }: RecentProps) {
	const [active, setActive] = useState<Topic>("experience");
	// An arriving query must never replace the example. Only a user choice
	// can open the current reading, and only for this visit and account.
	const [openId, setOpenId] = useState<string | null>();
	const readingId = work.reading?.id;
	const showingProgress = !!readingId && openId === readingId;
	const topics = sampleTopics();
	const q = topics[active];
	const choices = (part: "tab" | "phrase") =>
		topicIds.map((key) => (
			<button type="button" key={key} aria-pressed={key === active} onClick={() => setActive(key)}>
				{topics[key][part]}
			</button>
		));
	return (
		<div className="jade-cover" data-switched={openId !== undefined || undefined}>
			<div id="workbench-cover">
				{showingProgress ? (
					<ReadingCover work={work} />
				) : (
					<section className="jade-hero" aria-labelledby="sample-head">
						<JadeTrails className="jade-trails" />
						<div className="jade-hero-copy">
							<div className="jade-eyebrow">
								<Trans>招聘启事解读</Trans>
							</div>
							<h1 id="sample-head">
								{q.head}
								<br />
								{q.start}
								<span key={active}>
									{q.end}
									<JadeSwash />
								</span>
							</h1>
							<p className="jade-teaser">
								<Trans>对照招聘原话，分清硬性要求和加分项。</Trans>
							</p>
							<div className="jade-mini" aria-live="polite">
								<div>
									<span className="sr-only">
										<Trans>示例招聘启事</Trans>
									</span>
									“<mark className="jade-mark">{q.phrase}</mark>”
								</div>
								<p>
									<Icon name="check-circle" size={17} />
									{q.note}
								</p>
							</div>
							<JadePen className="jade-mini-pen" />
							<div className="jade-actions">
								<Link className="jade-action" to="/dashboard/job-readings" {...homeReveal}>
									<Trans>解读一份启事</Trans>
									<Icon name="arrow-right" size={17} />
								</Link>
								<Link
									className="jade-action jade-secondary"
									to="/dashboard/job-readings"
									search={{ sample: active }}
									{...homeReveal}
								>
									<Trans>看完整示例</Trans>
								</Link>
							</div>
						</div>
						<div className="jade-art">
							<div className="jade-desk">
								<div className="jade-folder" />
								<div className="jade-leaf" />
								<section className="jade-book" aria-label={t`招聘原文选句`}>
									<span className="jade-ribbon" />
									<div className="jade-stamp">
										<Icon name="book-open-text" size={17} />
										<Trans>示例招聘启事</Trans>
									</div>
									<h2>
										<Trans>用户运营实习生</Trans>
									</h2>
									<div className="jade-company">
										<Trans>青屿文化 · 杭州 · 实习</Trans>
									</div>
									<div className="jade-lines">{choices("phrase")}</div>
								</section>
								<JadePen className="jade-pen" />
								<div className="jade-note" aria-live="polite" aria-atomic="true">
									<b>
										<Icon name="check-circle" size={18} />
										{q.title}
									</b>
									<p>{q.note}</p>
								</div>
							</div>
						</div>
					</section>
				)}
			</div>
			<div className="jade-tail">
				{showingProgress ? (
					<Link className="jade-text-action" to="/dashboard/job-readings" {...homeReveal}>
						<Icon name="plus" size={16} />
						<Trans>解读新启事</Trans>
					</Link>
				) : (
					<div className="jade-switch" role="group" aria-label={t`试读一句`}>
						<span>
							<Trans>换一句试读</Trans>
						</span>
						{choices("tab")}
					</div>
				)}
				{readingId ? (
					<button
						type="button"
						className="jade-cover-toggle"
						aria-controls="workbench-cover"
						onClick={() => setOpenId(showingProgress ? null : readingId)}
					>
						<Icon name={showingProgress ? "book-open-text" : "clock-counter-clockwise"} size={17} />
						{showingProgress ? <Trans>返回首页示例</Trans> : <Trans>继续上次准备</Trans>}
					</button>
				) : (
					<small>
						<Icon name="info" size={15} />
						<Trans>也可以点选纸上的原句</Trans>
					</small>
				)}
			</div>
		</div>
	);
}

function ReadingCover({ work }: RecentProps) {
	const { reading, next, stage } = work;
	if (!reading?.id) return null;
	const job = reading.application;
	const role = job?.role && job.role !== "招聘启事解读" ? job.role : t`最近的招聘解读`;
	const company = job?.company && job.company !== "未核实公司" ? job.company : null;
	const interview = work.interview?.jobReadingId === reading.id ? work.interview : null;
	return (
		<section className="jade-hero jade-continue" aria-labelledby="continue-role">
			<JadeTrails className="jade-trails" />
			<div className="jade-hero-copy">
				<div className="jade-eyebrow">
					<Trans>继续上次的准备</Trans>
				</div>
				<h1 id="continue-role">{role}</h1>
				<p>{company || reading.posting?.trim().slice(0, 84) || t`已保存到我的记录`}</p>
				<div className="jade-actions">
					<Link
						className="jade-action"
						to="/dashboard/job-readings"
						search={{ readingId: reading.id, from: "home" }}
						{...homeReveal}
					>
						<Trans>继续看解读</Trans>
						<Icon name="arrow-right" size={17} />
					</Link>
					<Link
						className="jade-action jade-secondary"
						to="/dashboard/interview-prep"
						search={{ jobReadingId: reading.id, prepId: interview?.id }}
						{...homeReveal}
					>
						<Trans>准备面试</Trans>
					</Link>
				</div>
			</div>
			<aside className="jade-later">
				<div className="jade-agenda">
					<span className="jade-clip" aria-hidden="true" />
					<div className="jade-kicker">
						<Icon name="calendar-dot" size={17} />
						<Trans>下一步</Trans>
						{stage && <span className="jade-tag">{stage}</span>}
					</div>
					<h2>{next?.title || (job?.id ? t`查看岗位进度，安排下一步` : t`回看原文，找出需要确认的条件`)}</h2>
					{next?.sub && <p>{next.sub}</p>}
					{job?.id ? (
						<Link
							className="jade-text-action"
							to="/dashboard/applications"
							search={{ applicationId: job.id }}
							{...homeReveal}
						>
							<Trans>看岗位进度</Trans>
							<Icon name="arrow-right" size={16} />
						</Link>
					) : (
						<Link className="jade-text-action" to="/dashboard/my" {...homeReveal}>
							<Trans>查看我的记录</Trans>
							<Icon name="arrow-right" size={16} />
						</Link>
					)}
				</div>
			</aside>
		</section>
	);
}

function RecentMaterials({ work }: RecentProps) {
	const { reading, resume, interview } = work;
	if (!reading?.id && !resume && !interview) return null;
	return (
		<section className="jade-recent" aria-labelledby="recent-materials">
			<div className="jade-title-row">
				<h2 id="recent-materials">
					<Trans>最近保存</Trans>
				</h2>
				<Link className="jade-text-action" to="/dashboard/my" {...homeReveal}>
					<Trans>全部记录</Trans>
					<Icon name="arrow-right" size={16} />
				</Link>
			</div>
			<div className="jade-saved">
				{reading?.id && (
					<Link to="/dashboard/job-readings" search={{ readingId: reading.id, from: "home" }} {...homeReveal}>
						<JadeToolArt name="reading" />
						<span>
							<strong>{reading.application?.role || reading.posting?.trim() || t`招聘启事解读`}</strong>
							<small>
								<Trans>招聘解读</Trans>
							</small>
						</span>
						<Icon name="caret-right" />
					</Link>
				)}
				{resume && (
					<Link to="/builder/$resumeId" params={{ resumeId: resume.id }}>
						<JadeToolArt name="resume" />
						<span>
							<strong>{resume.name}</strong>
							<small>
								<Trans>简历 · 继续编辑</Trans>
							</small>
						</span>
						<Icon name="caret-right" />
					</Link>
				)}
				{interview && (
					<Link
						to="/dashboard/interview-prep"
						search={{ jobReadingId: interview.jobReadingId, prepId: interview.id }}
						{...homeReveal}
					>
						<JadeToolArt name="interview" />
						<span>
							<strong>{interview.role || interview.company || t`岗位面试准备`}</strong>
							<small>
								<Trans>面试准备 · {interview.questionCount} 道题</Trans>
							</small>
						</span>
						<Icon name="caret-right" />
					</Link>
				)}
			</div>
		</section>
	);
}

export function WorkbenchHome() {
	const { session } = useRouteContext({ from: "/dashboard" });
	const work = useRecentWork(session.user.id);
	return (
		<main className="jade-frame jade-home">
			<HomeCover key={session.user.id} work={work} />
			<div className="jade-title-row">
				<h2 id="workbench-tools">
					<Trans>求职工具</Trans>
				</h2>
			</div>
			<FeatureCards />
			{work.pending && (
				<p className="jade-loading" role="status">
					<Trans>正在读取最近的准备…</Trans>
				</p>
			)}
			{work.failed && (
				<div className="jade-problem" role="alert">
					<Trans>部分记录暂时无法读取。</Trans>
					<button type="button" className="jade-text-action" onClick={work.retry}>
						<Trans>重试</Trans>
					</button>
				</div>
			)}
			<RecentMaterials work={work} />
		</main>
	);
}
