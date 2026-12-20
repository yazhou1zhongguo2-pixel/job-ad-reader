<div align="center">
  <img src="apps/web/public/favicon.svg" width="64" alt="">
  <h1>这份招聘启事我读得懂</h1>
  <p><strong>从一句看不懂的岗位要求，到一段讲得清的个人经历。</strong></p>
  <p>中文求职工作台 · Web 端 · 支持自托管</p>
  <p><a href="#先体验一个岗位">体验示例</a> · <a href="#本地运行">本地运行</a> · <a href="#从哪里开始读代码">代码地图</a> · <a href="#项目来源与许可">项目来源</a></p>
</div>

![工作台首页，展示一则用户运营实习生招聘启事和六个求职工具](docs/images/workbench.jpg)

## 先体验一个岗位

> **“有社群运营经验优先。”我没实习过，还能投吗？**

先看招聘方用了哪个词。“优先”说明有相关经历会加分，单凭这一句，不能推出没有实习经历就不能申请。同一则启事里的“每周可到岗 3 天，连续实习至少 3 个月”，才是该拿出课表逐项核实的条件。

启动后，打开工作台，点 **看完整示例**。沿着示例里的用户运营实习生岗位，试试这三件事。

| 你要做的判断 | 可以怎么试 |
| --- | --- |
| 值不值得投 | 切换首页的“经验优先”“到岗时间”“活动复盘”，看同一则招聘启事里的三个短语各自意味着什么。 |
| 简历上写什么 | 如果你确实维护过社团群，写清你怎么整理报名信息、提醒成员、复盘出席情况。没有统计过的增长率可以留空。 |
| 面试时怎么讲 | 打开示例练习，先回答一道题，再对照岗位原句展开回答思路。可以从下面这一题开始。 |

![面试练习示例，将“如何保证每周到岗时间”与原文到岗要求、回答思路放在一起](docs/images/practice.jpg)

## 换成自己的招聘启事

<img src="docs/images/mobile-web.jpg" align="right" width="188" alt="手机浏览器中的求职工作台">

**读岗位**　粘贴招聘原文，按需补充技能和经历。先确认将发送的内容，再发起解读。对不理解的词或条件可以直接追问。

**整理经历**　在个人经历与优势中写下你做过的事。勾选愿意用于本次画像的事实，预览后再决定是否发送给 AI。

**准备材料**　选择或新建简历，修改内容、切换模板，预览并导出 PDF。保存岗位解读后，可以围绕该岗位继续做面试练习。

**跟进申请**　用求职看板记录投递阶段和下一步。回到“我的记录”重新打开保存的内容。遇到不清楚的地方，可以从用户反馈入口提交意见。

<br clear="right">

首页示例使用虚构资料。个人记录按账号保存，访客会话结束后可能丢失。示例适合初次浏览，正式使用建议建立独立账号。岗位解读只能辅助判断，合同、薪酬和到岗要求仍需向招聘方核实。

## 本地运行

准备 **Node.js 24、pnpm 12.16.1、PostgreSQL 18**。以下命令在 Bash 中执行，使用 Docker 启动一个仅监听本机的数据库。已有 PostgreSQL 时可以改用自己的空库。服务启动会自动执行迁移，请勿指向已有业务库。

~~~bash
git clone https://github.com/yazhou1zhongguo2-pixel/job-ad-reader.git
cd job-ad-reader
corepack enable
pnpm install --frozen-lockfile
node scripts/init-local.mjs
docker compose -f compose.local.yaml up -d --wait
pnpm build
node --env-file=.env apps/server/dist/index.mjs
~~~

打开 [本机工作台](http://127.0.0.1:3000/dashboard)。首次进入可以选择访客体验。通过 [健康检查](http://127.0.0.1:3000/api/health) 查看数据库和存储连接。首次导出 PDF 可能需要等待字体资源加载。

- 初始化脚本只创建本地配置，已存在的配置不会被覆盖。生成的密钥应随数据私下备份，丢失加密密钥会影响已保存的服务凭据。
- 内置示例和简历编辑不要求提供模型密钥。使用实时 AI 功能时，在设置里配置兼容的模型服务。发送前核对选中的内容和服务商，第三方服务可能收费。
- 本地配置开启访客访问。公开部署前请检查注册策略、访问范围、HTTPS、备份及模型费用。请勿上传个人简历、数据库、上传目录或环境文件。
- 停止应用后用 `docker compose -f compose.local.yaml stop` 停止本地数据库。再次启动使用同一份配置和数据卷。

<details>
<summary><strong>构建时内存不足</strong>　分两次生成浏览器文件和预渲染页面</summary>

将上面的一条 `pnpm build` 换成以下命令，每步结束后再开始下一步。

~~~bash
pnpm pdf:translations
pnpm --filter server build
pnpm --filter @reactive-resume/tooling capture:build
JOB_READER_BUILD_PHASE=client pnpm --filter web exec vp build
JOB_READER_BUILD_PHASE=prerender pnpm --filter web exec vp build
~~~

PowerShell 可用 `$env:JOB_READER_BUILD_PHASE='client'` 设置阶段，运行 `pnpm --filter web exec vp build`，再改成 `'prerender'` 重跑。结束后执行 `Remove-Item Env:JOB_READER_BUILD_PHASE`。

</details>

## 从哪里开始读代码

| 想了解的部分 | 入口 |
| --- | --- |
| 工作台、导航与交互 | [Web 路由](apps/web/src/routes/dashboard) · [工作台组件](apps/web/src/features/workbench) |
| 招聘解读和追问 | [解读页面](apps/web/src/features/job-readings) · [服务端处理](packages/api/src/features/job-readings) |
| 面试练习和个人事实 | [面试准备](packages/api/src/features/interview-prep) · [优势画像](packages/api/src/features/profile-insights) |
| 简历和投递 | [简历服务](packages/api/src/features/resume) · [求职看板](packages/api/src/features/applications) |
| 服务启动及数据 | [服务入口](apps/server/src/index.ts) · [数据库迁移](migrations) |

## 项目来源与许可

本项目在 [Reactive Resume v6.1.0](https://github.com/reactive-resume/reactive-resume/tree/v6.1.0) 基础上二次开发。感谢 **Amruth Pillai 和 Reactive Resume 贡献者** 提供简历编辑器、模板、导出能力、账号体系和工程框架。

我们围绕中文求职场景扩展了招聘启事解读、针对岗位的面试准备、个人事实与优势、记录回看及反馈流程，重新组织了简历和求职看板的入口。Web 端重新设计了青绿色工作台、示例交互、响应式导航、深浅主题与页面转场。仓库保留移动端相关源码，文中的界面截图与运行说明针对响应式 Web。

这是一份独立维护的社区改版，与上游官方服务相互独立。源码按 [MIT 许可证](LICENSE) 发布，保留上游版权声明。随附字体、图标及其他第三方资产遵循各自的许可。
