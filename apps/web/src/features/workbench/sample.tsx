import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { Icon } from "@reactive-resume/ui/components/icon";
import { InterviewPractice } from "@/features/interview-prep/practice";

export const topicIds = ["experience", "schedule", "review"] as const;
export type Topic = (typeof topicIds)[number];

// The same three phrases are used on the cover, the reading, and the matching practice exercise.
// None of this example is submitted to the model or written to an account.
export function sampleTopics() {
	return {
		experience: {
			tab: t`经验优先`,
			head: t`写着“经验优先”，`,
			start: t`没实习过`,
			end: t`能投吗？`,
			phrase: t`有社群运营经验者优先`,
			title: t`优先是加分项`,
			note: t`启事没有把实习经历列为硬性条件。`,
			ask: t`没实习过能投吗？`,
			answer: t`可以考虑投递。“优先”说明招聘方更看重这类经验。即使没实习过，你组织过社团招新、维护过活动群，也可以用这些真实经历说明自己会怎么做。`,
			next: t`先核对课表，再从做过的活动里找一个例子。`,
			questionIndex: 1,
		},
		schedule: {
			tab: t`到岗时间`,
			head: t`每周到岗三天，`,
			start: t`一定要`,
			end: t`连续吗？`,
			phrase: t`每周可到岗 3 天`,
			title: t`先分清两种时间要求`,
			note: t`“连续”指三个月，具体排班要确认。`,
			ask: t`每周三天能分开吗？`,
			answer: t`原文要求每周到岗 3 天，实习持续至少 3 个月。没有写一周内的 3 天是否要连着排。你可以把上课时间列出来，再向招聘方确认排班。`,
			next: t`可问“周一、周三、周五分别到岗，符合要求吗？”`,
			questionIndex: 4,
		},
		review: {
			tab: t`活动复盘`,
			head: t`岗位要求写复盘，`,
			start: t`到底要`,
			end: t`做些什么？`,
			phrase: t`输出活动复盘`,
			title: t`从签到表找到改进点`,
			note: t`核对报名和到场人数，再找改进办法。`,
			ask: t`“复盘”要做什么？`,
			answer: t`把活动做完后的情况再看一遍。比如，先对照报名表与签到表，看看哪些人没有到场，再结合通知时间和同学反馈找原因。`,
			next: t`准备一个你根据反馈改过活动安排的例子。`,
			questionIndex: 0,
		},
	};
}

function sampleLesson() {
	const topics = sampleTopics();
	const community = t`负责社群日常维护`;
	const activities = t`参与策划每月的线下活动`;
	const excel = t`熟悉 Excel`;
	const recap = t`整理报名与到场数据，` + topics.review.phrase + "。";
	const schedule = topics.schedule.phrase + t`，连续实习至少 3 个月。`;
	const responsibilities = community + "，" + activities + "。";
	const requirements = excel + "，" + topics.experience.phrase + "。";
	const posting = [t`岗位职责`, responsibilities, recap, "", t`任职要求`, schedule, requirements].join("\n");
	const questions = [
		{
			topic: t`活动复盘`,
			question: t`活动当天到场的人比报名少了很多，你会怎么找原因？`,
			evidenceQuote: recap,
			approach: t`说清活动目标和人数差距。先核对数据，再看时间冲突、提醒方式和同学反馈。最后说明下次会怎样改。`,
		},
		{
			topic: t`社群沟通`,
			question: t`新同学加入社群后一直不发言，你会如何了解他们的需求？`,
			evidenceQuote: community,
			approach: t`说说当时群里有哪些人，举一次你发起的提问、投票或访谈，再说你根据反馈做了什么调整。`,
		},
		{
			topic: t`活动策划`,
			question: t`只有一周时间，怎样安排一次线下活动？`,
			evidenceQuote: activities,
			approach: t`先确认场地和预算。倒推招募、物料、提醒和现场分工的时间，最后交代如何收集反馈。`,
		},
		{
			topic: t`表格处理`,
			question: t`你怎样用 Excel 处理重复的报名信息？`,
			evidenceQuote: excel,
			approach: t`说明报名表的字段，保留原表，用你熟悉的方法去重，解释哪些记录需要人工确认。`,
		},
		{
			topic: t`时间安排`,
			question: t`下学期课程变动时，你如何保证每周到岗时间？`,
			evidenceQuote: schedule,
			approach: t`把已知的课表和考试周列出来。说清能到岗的日期以及冲突时的沟通安排。对还不确定的时间，明确何时能确认。`,
		},
	];
	return { posting, questions, topics, responsibilities, excel };
}

type SampleLessonProps = { topic: Topic; practice: boolean };

export function SampleLesson({ topic, practice }: SampleLessonProps) {
	const { posting, questions, topics, responsibilities, excel } = sampleLesson();
	const item = topics[topic];
	const phrase = (key: Topic) => (
		<Link
			to="/dashboard/job-readings"
			search={{ sample: key }}
			replace
			resetScroll={false}
			className="jade-phrase"
			activeOptions={{ exact: true }}
		>
			{topics[key].phrase}
		</Link>
	);
	return (
		<main className="jade-frame jade-lesson">
			<Link
				to={practice ? "/dashboard/job-readings" : "/dashboard"}
				search={practice ? { sample: topic } : {}}
				activeOptions={{ exact: true }}
				className="jade-text-action"
			>
				<Icon name="arrow-left" size={16} />
				{practice ? t`返回岗位解读` : t`返回工作台`}
			</Link>
			<div className="jade-lesson-heading">
				<div>
					<h1>{practice ? t`面试准备` : t`用户运营实习生`}</h1>
					<p>
						{practice ? t`用户运营实习生 · 青屿文化` : t`青屿文化 · 杭州`}{" "}
						<span className="jade-tag">
							<Trans>示例启事</Trans>
						</span>
					</p>
				</div>
				<div className="jade-actions">
					<Link to="/dashboard/job-readings" activeOptions={{ exact: true }} className="jade-action jade-secondary">
						<Icon name="plus" size={16} />
						<Trans>解读自己的启事</Trans>
					</Link>
					{!practice && (
						<Link to="/dashboard/interview-prep" search={{ sample: topic }} className="jade-action">
							<Trans>用这个岗位准备面试</Trans>
							<Icon name="arrow-right" size={16} />
						</Link>
					)}
				</div>
			</div>
			{practice ? (
				<InterviewPractice
					sample
					key={topic}
					posting={posting}
					initialIndex={item.questionIndex}
					questions={questions}
				/>
			) : (
				<div className="jade-reader">
					<section className="jade-card jade-paper">
						<div className="jade-kicker">
							<Icon name="book-open-text" size={18} />
							<Trans>招聘原文</Trans>
						</div>
						<h2>
							<Trans>用户运营实习生</Trans>
						</h2>
						<p className="jade-meta">
							<Trans>青屿文化 · 杭州 · 实习</Trans>
						</p>
						<h3>
							<Trans>岗位职责</Trans>
						</h3>
						<p>{responsibilities}</p>
						<p>
							<Trans>整理报名与到场数据，</Trans>
							{phrase("review")}。
						</p>
						<h3>
							<Trans>任职要求</Trans>
						</h3>
						<p>
							{phrase("schedule")}
							<Trans>，连续实习至少 3 个月。</Trans>
						</p>
						<p>
							{excel}，{phrase("experience")}。
						</p>
						<small>
							<Icon name="info" size={16} />
							<Trans>点选画线的词句，查看对应的解释。</Trans>
						</small>
					</section>
					<section className="jade-card jade-answers">
						<div className="jade-title-row">
							<h2>
								<Trans>问问这个岗位</Trans>
							</h2>
							<span className="jade-tag">
								<Trans>示例问答</Trans>
							</span>
						</div>
						<div className="jade-chips">
							{topicIds.map((k) => (
								<Link
									to="/dashboard/job-readings"
									key={k}
									search={{ sample: k }}
									replace
									resetScroll={false}
									activeOptions={{ exact: true }}
								>
									{topics[k].ask}
								</Link>
							))}
						</div>
						<div aria-live="polite" className="jade-answer">
							<blockquote className="jade-excerpt">
								“{topic === "schedule" ? questions[item.questionIndex]?.evidenceQuote : item.phrase}”
							</blockquote>
							<h3>{item.title}</h3>
							<p>{item.answer}</p>
							<div>
								<Icon name="arrow-right" size={16} />
								{item.next}
							</div>
						</div>
						<p className="jade-meta">
							<Trans>用自己的招聘启事开始解读，就能继续自由提问。示例不会写入你的记录。</Trans>
						</p>
					</section>
				</div>
			)}
		</main>
	);
}
