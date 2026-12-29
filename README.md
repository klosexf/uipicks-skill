# UIPicks Skill

让 AI 直搜 UIPicks 的 UI 组件、页面区块、页面模板和交互动效，核对真实案例，结合产品定位设计和实现界面。

## 让 AI 安装

将下面这句话发给支持 Skill 安装、具备联网与文件操作能力的 AI：

> 请帮我安装这个 UIPicks Skill：https://github.com/klosexf/uipicks-skill/tree/main/skills/uipicks-reference

也可以使用 [Skills CLI](https://www.skills.sh/docs/cli)：

```sh
npx skills add klosexf/uipicks-skill
```

也可以从 [UIPicks 官网下载同版 ZIP](https://www.uipicks.top/downloads/uipicks-reference.zip)。首次查找页面、组件或动效就会深入收录站，打开原作或演示，并主动换路径补查。说「给我 3 个」指定的是展示数量。

客户端是否需要重新加载 Skill，以它的实际提示为准。普通聊天网页未必支持本地安装。

## 查案例、搭配页面和接入项目

> 用 UIPicks 找两个点击时从指尖位置起波纹的 React 按钮。试用后给我预览、原站链接和代码获取条件。

> 帮我为 AI 写作工具的官网选一套能搭配使用的页面模板、定价区块、试用按钮和点击反馈。保留品牌色，先给取舍和可打开的参考。

> 把选中的第二个按钮接到当前 React 项目。沿用表单状态、现有间距和配色，验证触屏、键盘、提交失败和再次点击。

可以直接问「能加附件的聊天输入框」「图文登录页」「按下去有波纹的按钮」。脚本先查原词，查不到再尝试换词，在同类相关候选里优先展示站内演示。每一次尝试和命中的功能线索都能查到。加 `--raw` 可查看原目录顺序。

AI 按需求分开查询，保留技术栈和实际操作要求。入选前要核对案例原作和状态。免费预览、源码和商业使用条件分别确认。用户只问选型时不会改项目。

[案例检索与选型指南](skills/uipicks-reference/references/cases.md)提供脚本用法、按 ID 取详情、跨模块去重和检索失败的处理方法。网站尚未提供案例接口或服务不可用时，仍可以通过来源目录查找原站。

## 把四项工作放进一次评审

可以单独提一项，也可以把下面这段话连同截图发给 AI。

> 用 UIPicks 改版这个天气页，保留数据和画板尺寸。找真实页面，标出原图细节在成稿中的位置。让我试用横向翻页和纵向列表，比较选中晚 8 点并在顶部显示预报需要几步。另找一套天气图标，列清下载入口、缺项和许可。

- [截图改版](skills/uipicks-reference/references/ui-design-workflow.md)会结合原图核对画板、信息层级和关键状态。
- [页面参考](skills/uipicks-reference/references/page-references.md)可以放大对照、挑选细节、记录取舍并导出清单。
- [交互比较](skills/uipicks-reference/references/compare-interactions.md)支持试用两条路径，分别记录目标、误选恢复和测量限制。
- [资源对照](skills/uipicks-reference/references/source-recommendations.md)逐项核实实际入口、素材和许可。缺项会单独说明。

安装后可以先打开[随包阅读器示例](skills/uipicks-reference/assets/reader.html)。要把本次成果汇总到同一个离线页面，请让 AI 按[项目评审指南](skills/uipicks-reference/references/studio.md)生成评审页。校验脚本需要 Node.js 18 或更高版本，自动操作测试还需可用的 Playwright 与浏览器。

## 一次探索三种构图

> 用 UIPicks 为我的菜谱详情页出三个方案。保留食材、用量、收藏、烹饪步骤和原画板尺寸。请把参考原图、来源和三稿放在一起。

同一个人选晚餐、清点食材、在灶边接着做菜时，关心的信息和第一步操作都不同。Skill 先按三个场景分别找参考，画六张草图选三，再用同一份内容实现三个页面。交付前逐对复看主体区域、浏览顺序和操作入口。只有换色、换图或移动按钮的方案会退回重画。

[查看三稿流程和可离线使用的复看工具](skills/uipicks-reference/references/three-layouts.md)。复看工具使用设计者测量的区域，成稿仍需看图和实际操作。指定单稿、局部精修或只试配色时按你的要求执行。

## Mac 和网页怎么验收

> 用 UIPicks 设计一个 Mac 个人知识库。按找回笔记、专注阅读和凭封面查找三种场景出稿。保留搜索与星标，缩窄窗口再恢复时检查选中的笔记。

- **Mac 应用**　实测窗口缩放、面板切换、快捷键、外观与当前对象操作。用浏览器模拟窗口时，交付结果会标明限制。
- **官网和落地页**　检查宽窄重排、放大文字、键盘、减少动态效果，以及从首屏承诺到操作结果的路径。
- **数据后台和 Web 工具**　检查重排、放大文字、键盘、筛选与数据一致性、异常恢复。切换周期后继续按 Tab，核实焦点位置。

按[平台规范和验收示例](skills/uipicks-reference/references/desktop-web.md)记录运行环境、主画板、第二种宽度和操作截图。母稿与其余各稿分别验收。缺少运行条件时只能交付标明未测项目的预览。校验脚本检查文件和记录之间的对应关系，审美与操作仍需真实查看和验证。

## 使用

安装后直接提出需求，例如：

> 用 UIPicks 帮我找适合内容网站的网页搜索框参考。希望有较好的视觉完成度，兼顾输入建议、键盘操作和移动端体验。

> 我想做一个 AI 对话 Agent，找几个聊天进行中的页面样式：要看得到用户提问、AI 回答和继续输入区，优先多轮对话。

> 用 $uipicks-reference 参考这张图，为我的资源导航网站出 5 个卡片 UI 方案。先看市场案例，从美观、舒适度等维度评分，说明如何改编，最后给我可比较的效果图和预览。

> 用 $uipicks-reference 为这个首页找两个设计方向。保留品牌配色。先给文字，逐个说明参考图上哪个细节影响了布局，用户第一眼会看到什么，以及这个方向要付出什么代价。

> 用 $uipicks-reference 精修这个页面。我喜欢现有布局和操作方式，请沿用品牌色和内容，给我同一状态、同一尺寸的改前改后对照，并指出哪里更容易看清或操作。

具体案例优先通过 [UIPicks 案例检索](https://www.uipicks.top/components/) 定位。查找网站、真实产品页面或需要独立补查时，Skill 将读取 [UIPicks](https://www.uipicks.top/) 的最新来源目录，按素材标签和访问条件选择来源，再去原站按需查看。从视觉完成度、实用性、交互体验和需求匹配四个方面评审，展示实际看过的图片、原始链接、具体借鉴点、取舍和未核验项。

查找前先确定对象、状态、必须可见内容和排除项；看图通过这些条件后再比较设计。交付前逐张核对，合格案例不足时少给。AI Chat 默认查找有提问与回复的对话画面；明确要欢迎页或空状态时按该要求筛选。工具失败不会放宽入选条件。

协议 v4 增加可检查的查找记录：保留用户原话与推断、实际查询、候选去留、逐图证据、原站访问、补查比较和停止原因。初选后继续寻找可能替换入选方案的候选，不把数量达标当作找到了最优。

调用方将记录放在本次任务工作目录，使用随包模板和只读校验脚本；不上传 UIPicks、不写入 Skill 安装目录。有 Node.js 时执行：

```sh
node <Skill目录>/scripts/validate-report.cjs <本次记录.json>
```

脚本检查硬条件、交付图证据引用、原始案例去重、原站访问记录及补查一致性。通过仅表示记录结构和关联通过，不证明图片内容、工具引用真实性、需求理解完整或全网最优。无 Node.js 时按指南人工核对并注明未运行程序校验，不自动安装运行时。

维护时用 [AI Chat 回归场景](tests/ai-chat-regression.md) 复测，包括正常对话、误选开场页、状态切换、免费源码要求与工具失败。格式检查不能代替实际看图和交互验证。

## 从参考到产品 UI

探索方向时，先确认用户来到界面要完成什么任务，再从真实案例或你提供的截图中指出值得借鉴的细节。每个方向说明适用人群、布局和主操作怎样变化，以及这样安排的代价。你可以先看文字方向，也可以直接要求按同一内容、状态和视口制作可比较的效果图。已选方向或给定品牌规范时，在相应约束内继续深化。

成稿会与同类产品的真实画面并排复看，逐项检查重心、节奏、排印和颜色。用户要求时可附同条件评分。缺少证据的项目会标为未核验。

默认输出可打开的 HTML/CSS 预览与实际渲染的 PNG。概念图或可编辑设计稿使用调用方已有的图像或设计工具；这些工具不包含在 Skill 中。只改编用户提供图片时不强制市场检索，不编造查找记录；无渲染/出图能力时明确未生成效果图。选择后的实现、提交与发布按当前任务授权执行。

完整流程见 [产品 UI 方案与效果图](skills/uipicks-reference/references/ui-design-workflow.md)。

## 版本与网站依赖

2026-12-29 新增四类案例查询、按 ID 打开详情、组合设计和选定后的项目接入。沿用现有来源检索与评审协议。案例实时读取网站构建的目录，离线包保留来源快照。

2026-12-21 增加[检索复核与逐屏盲评](skills/uipicks-reference/references/blind-review.md)。完整 App 改版至少检索 8 站、从 5 个来源取得可辨图片，去重初看 100 项、放大精读 50 项、重点比较 12 项，精选 4 至 8 项。整体对标近一年的真实应用，较早案例可借用局部。自评与独立评分逐屏取低值，低于 9 分退回。缺少独立复核或证据不足时只交受限草案。

2026-12-14 补齐 [Mac 和网页的设计规范及专项验收](skills/uipicks-reference/references/desktop-web.md)。新增桌面效率、创作工具和商业分析三个行业样本。

2026-12-14 增加[三稿构图检查](skills/uipicks-reference/references/three-layouts.md)、[从零探索](skills/uipicks-reference/references/fresh.md)、[行业对标](skills/uipicks-reference/references/critique.md)和[界面质感样本](skills/uipicks-reference/references/materials.md)，同时核对画板宽高、关键状态和可用性。

2026-11-28 增加 UI 精修流程。可以单独比较布局或视觉风格，也可以在既定方向内优化组件。主要参考说明适用条件与代价，选定的设计可以用样图和视觉规则延续到后续页面。

2026-11-27 更新了从真实参考推导和比较设计方向的流程，并加入按平台、技术栈和用途推荐资源网站的指南。继续使用研究协议 v4 和查找记录格式 v1。UIPicks 网站的安装指令指向本仓库 `main` 分支的 Skill 目录。安装包自带指南、模板和校验脚本，最新来源标签、路径及访问条件以当前网站响应为准。

## 内容与能力

- `skills/uipicks-reference/SKILL.md`：Skill 入口。
- `skills/uipicks-reference/references/research-guide.md`：随包评审与检索指南，包含参数及证据边界。
- `skills/uipicks-reference/references/source-recommendations.md`：推荐资源网站时如何筛选平台、技术栈和用途，以及如何核对原站入口。
- `skills/uipicks-reference/references/ui-design-workflow.md`：产品约束、逐稿对标、参考改编、方案制作、效果图输出与真实验收。
- `skills/uipicks-reference/references/report-template.json`：未填写的查找记录模板，不能直接当成通过的案例。
- `skills/uipicks-reference/scripts/validate-report.cjs`：无第三方依赖的只读 Node 校验器，不联网、不抓图、不修改记录。
- 仅使用免费、无需登录或订阅的公开来源路径；图片留在原站。
- 随包附带[离线来源目录](skills/uipicks-reference/assets/sources.json)，用于规划检索。未包含第三方账号、API Key 或自动安装脚本。
- AI 需要自己的网页/HTTP 和看图工具；交互实测、渲染效果图或概念图分别需要对应的浏览器、渲染或图像工具。Skill 不提供这些能力，也不保证模型的审美判断质量。
- 最新来源查询依赖 UIPicks 网站。生产接口或页面不可用时，按 Skill 指南回退到可读的来源目录并披露实际检查日期与限制；不能把安装成功当作联网检索或交互实测通过。

仓库只分发 Skill 与必要说明，网站数据由 UIPicks 维护，素材与许可条件以原站为准。

## 维护与验证

```sh
node --test tests/check-*.cjs
```

结构与关联的回归检查覆盖未知硬条件、错图取证、原站限制、重复案例、伪补查、SPA 路由及无工具降级。测试中的 example.org 和观察内容均为虚构数据，不能冒充实际找图结果。真实任务的人工盲评流程见 [找图质量评测](tests/reference-search-evaluation.md)；没有人工标注时不报告质量提升百分比。

已安装的客户端需要更新本仓库的 Skill 文件，并按客户端要求重新加载；GitHub 更新不会自动替换每个客户端的本地副本。
