# Mac 与网页的设计和验收

先区分使用环境和交付形态。运行在 Mac 浏览器里的网页走 Web。Mac App 须在实际 macOS 应用窗口走查，写明 AppKit、SwiftUI 或混合内容区。静态效果图、浏览器仿 Mac 标注局限，禁止称为原生实测。跨端产品每端一份基线与评审。口述任务不指定尺寸时按内容定一个主画板并写下选择理由，预先定好最窄支持范围。窄窗和放大状态作为另附证据。

## 用途决定第一眼

|场景|原图起点与复看位置|可以迁移的关系|需要放弃什么|
|---|---|---|---|
|Mac 长文与知识管理|[UpNote](https://snaps.design/apps/upnote?device=mac) 笔记和正文、[Simplenote](https://snaps.design/apps/simplenote?device=mac) 编辑区、[Pile](https://ivomynttinen.com/gallery/pile-timeline-markers-design-ui/) 时间定位|回到原稿时保留所选条目。精读压低导航对比，查找时让匹配词贴着摘要|无需索引时收起一栏，不用多列证明专业性|
|Mac 批处理和检查器|[Ivo Mac](https://ivomynttinen.com/gallery/macos/) 文件树、[Raycast](https://snaps.design/apps/raycast?device=mac) 命令入口|先区分全局位置、对象选择、局部属性。单对象操作贴近对象，多选后明确影响范围|避免把常用动作藏在右键或悬停后|
|品牌、AI 工具和 SaaS|[Daisy AI](https://supahero.io/hero/daisy-ai)、[Framer](https://supahero.io/hero/framer-website-builder-tool)、[Curated](https://curated.design/) 首屏|按访客意图试成果主视觉、直接输入、可复用案例。长标题短行时复看图像焦点，点击后给真实下一步|作品与产品截图分开，不能以渲染海报代替使用结果|
|数据、运营与交易|[shadcn](https://ui.shadcn.com/blocks) 侧栏与表、[Kombai](https://kombai.com/gallery/web/dashboard/) 指标和图表、[Ivo](https://ivomynttinen.com/gallery/web-apps/) 列表与详情|先定比较基准，再决定趋势、排名、异常。金额和计数右对齐，使用等宽数字。同一颜色跨图保持含义，异常加文字|没有有效分母时不用百分比，不能用装饰曲线暗示真实趋势|
|电商、作品集和内容|[Supahero](https://supahero.io/)、[Navbar](https://www.navbar.gallery/) 分类与导航|找商品先给可比较差异和价格，精读保住行长和返回位置，作品展示允许不同比例|窄屏不应丢掉筛选与购买入口|

这些是检索起点。按当次条件换同任务和相邻任务的原图，分别记录缩略、可读原图、原型与实测状态。明确从哪一处借鉴、影响了什么、有什么代价。母稿缩小后先看主体，再以 100% 查文字、色彩、图标和基线。三种不同路径依然遵守同一套功能和数据。不要把三种路径固定成图库目录里的三种外观。

## 出图前写入项目 DESIGN.md

每个决定写清依据、对哪个区域生效和验收方法。以下从上述案例提炼，数值由本次内容试排确定。每种平台先锁定文字角色、对齐线、间距和强调色含义，再试主构图。只有同时观察得到的关系才写作原图依据，交互意图另列为待测假设。

|类型|先确定的版式关系|颜色、控件与质感|退回试排的信号|
|---|---|---|---|
|Mac 窗口|用最长标签、典型列表行和一段正文试排。窗口可用宽度减去固定栏宽与分隔，确认主体仍好读。工具和所控面板对齐。写清最窄尺寸和收栏顺序|参考 UpNote 对比 Simplenote。正文用稳定底色，弱化非当前面板，选中、失焦、悬停可区分。原生窗控所在位置不叠画第二套。收栏后保留可发现的恢复入口|正文因窗口变宽铺满整行，缩窄后索引挡住内容，列表标题或时间挤成碎行，选中态与悬停态相同|
|品牌和产品网站|用实际主张、操作和一件作品定首屏。标明文案最大行宽、标题转折和图像焦点。分别试长标题、窄屏裁切与无图退路。下一区紧接首屏承诺|对比 Artboard Studio 的主动作与 Daisy AI 的作品入口。用作品颜色校准按钮对比。叠字图在最亮和最暗处复核，必要时移动文案或局部压暗。交互变化避免依赖动画|主体被裁、按钮挡住样品、首屏只有口号，或点击后找不到刚才选中的样例|
|数据与专业工具|按最常比较的数据确定共用横轴和列宽。单位、时间窗、筛选范围就近标注。试最大金额、零值与最长名称。优先保留对象名、关键读数和操作，详情可由侧栏改为独立视图|对比 shadcn 表与 Kombai 经营概览。数值按位对齐，当前对象有位置反馈。图例、表格与详情共用语义色。跨组图共用量尺或显式标注各自范围。状态与分类避免共用含义相反的颜色|同一筛选下表图不一致、全局总数与局部读数混淆、行选中后无法辨认详情归属、缩窗后动作只能靠悬停|

复看时把三稿等比例缩小，遮住装饰后按任务说出第一眼、下一步和操作反馈。再把每稿与同平台原图按内容区宽度并排，核查主次、字体密度、控件质感和边缘对齐。若参考来自其他平台，只迁移已说明的色彩、比例或明暗关系。原样显示参考图并附来源，独立标明实截、宣传图、组件演示与概念图。对照后若主任务辨认更慢、文字更难读或控制更难找，修复并保留复测结果。

## 平台检查

下列项目是本 Skill 的验收约定。平台文档提供原则，不规定某个固定画板、视觉风格或评分。

**macos**　参考 Apple [Mac 平台](https://developer.apple.com/design/human-interface-guidelines/designing-for-macos)、[窗口](https://developer.apple.com/design/human-interface-guidelines/windows)、[侧边栏](https://developer.apple.com/design/human-interface-guidelines/sidebars)、[工具栏](https://developer.apple.com/design/human-interface-guidelines/toolbars)。优先系统窗口按钮、系统字体和熟悉的快捷键。按频率排序工具并为溢出留出口。材质服务层级，工作内容保持清楚。缩窗优先内容与选择，低频面板按需折叠。

- resize　主窗口缩窄再恢复，核对所选对象、滚动位置和常用动作。
- panes　切换来源列表、详情或检查器，关闭后确认还可找回。单栏任务检查导航返回。
- keyboard　使用实际快捷键、搜索或 Tab、Esc，核对焦点归还与输入框冲突。
- appearance　复看明暗或对比度变化，以及窗口激活与失焦，区分自定义主题与系统主题。
- context　对当前对象操作并确认反馈和取消。若有右键菜单或悬停动作，核对替代入口。

**web-site / web-app**　参考 W3C [重排](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html)、[焦点不被完全遮挡](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html)、[目标大小与例外](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)、[对话框](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)、[数据表](https://www.w3.org/WAI/tutorials/tables/)。按内容断点重排，图文焦点分别决定。不可压缩的二维图表或表格限定局部滚动并保留标题。一般字号正文对比至少 4.5:1，颜色以外给文字或形状线索。

- reflow　宽窗口、断点附近与窄窗检查横向溢出、固定栏和触摸主路径。可重排内容补看 320 CSS px。
- zoom　实际放大文字或浏览器缩放至 200%，说明手段，检查遮挡、完整读取和操作。缩略截图不算。
- keyboard　Tab 到主要操作，用 Enter 执行，查焦点可见、弹层内循环、Esc 退出及返回。用键盘切换周期、筛选和分页后，确认焦点仍在相应控件，下一次 Tab 延续任务顺序。控件消失时将焦点送往合理的下一步，例如清空条件后回到搜索框。不要只用脚本直设焦点，至少从页面起点走一遍。
- web-site 另测 motion（减少动态效果后内容与控制不丢失）和 conversion（首屏承诺到落点，检查触屏，样例生成和真实服务明确分开）。
- web-app 另测 data（表、图、筛选与统计范围一致，抽算一笔或核实实体归属）和 recovery（空结果或失败后恢复、键盘返回或清空条件）。

## 与主流程共用的记录

在 baseline.json 顶层填 platform 和 profile，取值为 macOS 与 macos，或 Web 与 web-site / web-app。评审 platform 与其一致。每份 master 和 delivery.screens 项加 `"platformCheck":{"report":"qa/A.json"}`，母稿沿用同一记录。文件相对评审目录。执行 check-design.cjs 的 --master 和 --delivery 即会运行[专项校验脚本](../scripts/platform.cjs)。每份报告格式如下，把 tests 中的示意键替换为上述对应五项，sha256 是文件字节摘要。

```json
{"variant":"A","profile":"web-app","screenHash":"主图 SHA-256","runtime":"browser","environment":"实际系统和渲染器版本","method":"如何操作和测量","width":1440,"height":900,"frames":{"compact":{"file":"qa/A-small.png","width":390,"height":844,"scale":1,"sha256":"摘要"},"action":{"file":"qa/A-action.png","width":1440,"height":900,"scale":1,"sha256":"摘要"}},"tests":{"reflow":{"result":"通过","action":"缩到窄屏","observed":"表格在局部滚动，页面无横滚"}}}
```

runtime 选 appkit、swiftui、mac-app、browser 或 static。窄宽两幅证据默认跨越 390 与 960 CSS px，只支持限定范围时写 baseline.viewportReason。每项包含实际动作和结果。失败须修复，未测填 result 为未核验和 reason，只能标为受限预览。母稿与证据一并冻结。脚本检查记录、关联、尺寸及变更，无法证明审美、操作真实性或全面符合无障碍标准。人工复看截图、实际操作并报告未测范围。
