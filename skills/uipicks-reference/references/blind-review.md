# App 必审项

在截图改版、参考合成、设计成稿和交互两版交付前逐屏执行。离线、没有足够实图或没有独立评审时，说明缺失并交标明未验的预览。单纯找资源、看历史演变、只给用户原图建议时不强制出新稿。

先用[检索校验脚本](../scripts/app-research.cjs)核对来源与独立复核记录，再用[盲评脚本](../scripts/blind-review.cjs)准备匿名画面并封存评分。

## 1　分清整屏和局部

- 同一场景至少两款不同的成熟产品，找近一个日历年内有依据的真实整屏。按审核当天往前推一年，含边界。优先主流在用版本。逐图存来源、可定位的日期与原图、适用范围和质量依据。优先实际截取日期，其次有明确配图的版本发布记录、同期作者实测图。后两项写明只是时间旁证，写出版本或未知。访问时间、网页更新、转载、文件时间、商店最近发版和人气均不能证明截图新。证据冲突按能确认的旧时间处理。留意旧版对照和文章复用图。
- 旧图和日期不明的图照样看。适合时标为 component，写下具体控件、信息对应关系或状态、迁移位置及限制；按目标平台、触控和当前任务重新验证。它们能出现在参考板，不能当当代整屏样本计数、混入评分或拖低得分。用户输入无日期限制。
- 每组须同平台、同任务、同类型页面和相近密度。细小状态差异明确记录，只比较可见的共同部分。弹层、全屏转换或主要决策变化另组，不用首页替代。找不到时只评有据部分。进入独立评审前逐项核对原始来源，脚本不能替人验证日期真实性、同类程度或美感。

## 2　盲评和封存

1. 在任务目录内先列完各稿 inventory。按组写 pool.json，包含 date（当天）、scene、platform、criteria 和 items。每个条目有 role、file、state。candidate 是本次一张原图。benchmark 另填 product、source（公开网址）、date、dateType（capture / release / firsthand）、basis、proof（原始证据文档）、dateAnchor（该文档中含 YYYY-MM-DD 的定位文字）、imageAnchor（指向本图的文件名或链接）、scene、platform、quality、match、gap。非 ISO 日期可附保留原文、定位、换算和来源的核实记录。component 另填 product、source、basis、region、adapt、limit，有日期再填 date。
2. 执行 `node scripts/blind-review.cjs prepare TASK/pool.json r1`。按 r1/ballot.json 顺序，统一视口等比看 r1 下编号 HTML，或用同规格截图交付独立评审。禁止给评审看 key、源文件名、设计解释、推荐、功能测试、自评分或样本身份。保留应用内真实内容和水印。优先无上下文独立评审。未看图不得自填或替他评分。
3. 评审在副本中填 reviewer 和 blind=true，按从优到劣排列所有 ranking 条目。每张先独立写 first，再填 score、veto、region（可定位部位）、strength、gap（10 分写已查风险及通过理由）、peer（另一编号）、contrast（相对差异与影响）。不能猜身份加分。总体排序和现代感独立，参照本身可以低分。先锁定完整原始评分单，再执行 `node scripts/blind-review.cjs seal TASK/r1.key.json TASK/vote.json TASK/result.json` 并揭晓。低分轮也封存，不许改票。返工换新编号重新混排，保留旧轮和差异。prepare 将本轮候选原件按摘要另存到任务内 blind-history，混排中只改一张时仍可复核同组的未改图。交付选中的每帧始终校验实际文件。
4. 单组每一张待交付图都要通过，自评和独立原分均须至少 9 且无否决。主稿、比较页、合并交付复查原图和证据。改图重评。9 只容许轻微局部差距，旧感和明显结构问题都退回。绝不因新稿在组内排第一自动通过。

## 3　逐屏证据

按[裸屏评分](ui-design-workflow.md#现代-app-裸屏评分)写 modern，independent 与原票 reviewer 相同。每帧另填 audit（封存 JSON 的任务内路径）、auditSha256（seal 输出）、independentScore、region、strength、benchmark（同组近一年实图路径）和 delta（该位置比实图哪里做得好，哪里有差距及影响）。reason 说明自评依据。公布最低原分、排名、对标和差距，功能验收单列。每次重放都核时间窗。文件摘要用来发现样本或评分错配，无法证明评审人身份或审美结论。保留匿名稿原样与评审回复，披露可从语言、品牌和重复状态推断身份的局限。

## App 检索独立复核

正式 App 母稿、整屏修订、独立 A/B 和参考板里的本次新稿都执行。检索和审美分别审核，任一未过都退回。实际展示可按用户要求少给，内部精选仍为 4 至 8 项。

1. 从同类实图开始，再找相邻任务、操作组件、趋势图和视觉表达。受阻时主动换关键词、路径和图库。用不同站点补查。去掉换尺寸、换角度和同款连续状态，不能拿列表入口、模糊占位、图标或纯装饰凑数。至少查 8 站，5 个来源有可辨原图，去重初看 100、精读 50、重点比较 12。全屏公开预览与静态海报只支持能辨认的局部，不推断真实操作。站外补充不计入上述数量。
2. 按设计主流程填写 designBasis.areas、style、icons 和覆盖清单。对每张初筛或精读图，在 visualReview.imageId 对应的 evidence 上写 sha256（实际图片内容的 64 位小写十六进制摘要），toolRef 标明可复查位置。入选原件必须与 references 中相同 candidateId 的 image 一致。功能和审美分别写理由，两路各保留入选与落选对手。
3. 在任务目录运行 `node <Skill>/scripts/validate-report.cjs research.json --coverage profiles.json --design-preflight`。状态 ready 后交给独立评审人或独立子 Agent，要求抽看原图、确认链接和去重，核对计数、场景、跨站补查、日期及取舍。不可替独立评审人填结果。受阻、退回或无法核实先补查，确有缺口只能交明确标注的草案。
4. 请独立评审将结论写入 research-audit.json。根字段 author、reviewer 为不同人员，verdict 取 pass 或 reject，reportSha256 与 profilesSha256 分别绑定两份 JSON 的原始字节，sources、deduplication、relevance、limits 分别写实际判断，functional、aesthetic 各含 chosen、alternative、reason，前两个值从 crossSite.selected 和同路 tracks 的未入选项中选取。独立判断后运行下面的检查，再进入正式母稿。文件摘要只能检出错配，真实身份、取样质量和用户原话仍须人工核实。
5. 设计评审和 A/B 计划同填 research、profiles、researchAudit 三个相对文件名。参考板用 report、catalog、researchAudit 指向相同三份证据，designFile 指向实际 review.json。评审、实测、交付、合并时都重读证据，变动后重新验收。调用 `node -e "require(process.argv[1]).inspect({research:'research.json',profiles:'profiles.json',researchAudit:'research-audit.json'},'.')"` 后接脚本 app-research.cjs 的绝对路径可单独核对。
6. 只有用户明确指定局部微调、忠实还原或限定资料才可缩小范围。此时用 revision，在各入口写同一个 userScope，含 kind（local、replica 或 sources）、request（本次用户原话）、quote（逐字限定语）、keep、change。local 要在各入口写 appearanceChange 为 false，sources 写出非空 sources 清单。已有品牌、给了截图、展示数少和 scopeReason 都不足以豁免。限定范围必须披露，仍要做逐屏视觉盲评。
