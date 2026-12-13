# 视觉构图与版式

用于网页、App 和静态效果图的出图与评审。先从真实内容和使用状态明确要解决的视觉问题，优先沿用客户确认的布局、品牌和项目规范。按[设计依据与验收](design-evidence.md)记录采用的判断、专业出处、本稿取值和实测结果。涉及候选色、色彩角色和对比度时，使用[界面配色检索与试配](interface-color.md)。

## 1. 焦点随任务，重心看全图

- **适用**　决定用户打开一个页面或遇到关键状态时，先看什么、接着看什么。对并列方案或同级指标，可让整组成为焦点。
- **做法**　先把主焦点写成一个可识别的字段、图形或操作，再用位置、字重、大小、留白或对比组织阅读顺序。把大图、深色区和留白一起观察，判断最重的块是否服务于任务。改版只调正在造成竞争的因素。
- **比较构图**　用[母稿与构图对照](ui-design-workflow.md#4-推导并比较设计方向)观察首屏主区、组内关系与阅读顺序。同一内容可以用通栏视觉、信息与地图同组或图表与主值同组等结构。弱化一个区域时，交代它去了哪里，确认关键数据和操作仍能找到。对照图同尺寸呈现。
- **验收**　用实际效果图的缩略图或轻度模糊图看主焦点和重心。彩色和灰度各看一遍，检查颜色、面积和对比是否把视线拉向无关区域。记录观察结果，阅读速度留给用户测试。
- **来源**　[Interface Design · 焦点与层级](https://github.com/Dammyjay93/interface-design/blob/main/.claude/skills/interface-design/SKILL.md#one-focal-point-per-view) · [Impeccable · 布局评审](https://github.com/pbakaus/impeccable/blob/main/.agents/skills/impeccable/reference/layout.md)

## 2. 有关系的元素用共同边线

- **适用**　跨模块扫读、横向对比数据、图文并列。
- **做法**　先指定最有用的左／右边线和列起点。横向比较的文字或数字优先检查基线。图标或插画按可见轮廓复看，允许在保留文字边线和内容区域的前提下微调；全幅元素可以另用容器边缘。
- **验收**　在原尺寸用参考线或渲染坐标验证共线对象。边线、中心轴或基线各自承担什么阅读关系，从画面上应能看出来。
- **来源**　[Better Layout · 对齐与布局](https://github.com/jakubkrehel/skills/blob/main/skills/better-layout/SKILL.md)

## 3. 先用距离说明归属

- **适用**　标签与值、标题与正文、说明与图表、当前值与历史值。
- **做法**　组内相关内容相邻，组间留出可辨认的距离。相同用途复用项目间距样式。表格和密集列表等需要可见边界时，可以保留线或容器。
- **验收**　逐个检查说明和状态有没有贴错对象。移到窄屏、切换状态或替换长内容时，也能读出同样的归属。
- **来源**　[Better Layout · 用间距分组](https://github.com/jakubkrehel/skills/blob/main/skills/better-layout/SKILL.md#group-with-space-not-lines)

## 4. 字体按信息角色分层

- **适用**　标题、主要数据、正文和辅助文字在同一视图中出现。
- **做法**　按角色定义字号、行高和字重，同角色复用。先用项目已有字体体系。高密度界面可用字重区分主次；需要比较或动态变化的数值可采用等宽数字。
- **验收**　在交付语言和实际字号下检查主值、次值与标签。用长内容、换行和多位数检查数字列及周围布局。注明像素取值是现有设计变量还是本稿试排值。
- **来源**　[Interface Design · 字阶与字重](https://github.com/Dammyjay93/interface-design/blob/main/.claude/skills/interface-design/SKILL.md#type-scale-is-a-ratio-and-weight-beats-size)

## 5. 用真实画面验收，覆盖适用的窄屏与状态

- **适用**　已有稿精修、生成效果图、可缩放的网页与 App。
- **做法**　比较前后时固定内容和状态，按[画板宽高的两次核对](ui-design-workflow.md#画板宽高的两次核对)验证固定画板或浏览器视口的宽与高。先看画面整体，再核对原尺寸的边线、字号、留白、裁切和溢出。可缩放界面覆盖代表性宽度和最窄目标宽度，用真实长文本或异常数据复看关键关系。
- **验收**　交付可见成图和实际走查记录。做了界面交互时，操作相关控件并核对切换后的状态。静态检查可以说明呈现结果，实际操作和用户行为需要对应证据。
- **来源**　[Impeccable · 布局与窄屏验收](https://github.com/pbakaus/impeccable/blob/main/.agents/skills/impeccable/reference/layout.md) · [Canvas Design · 构图精修](https://github.com/anthropics/skills/blob/main/skills/canvas-design/SKILL.md#canvas-creation)

### 例 · 手机行程卡

正常时先识别车次和出发时刻。临近检票发生变更时，将当前口号作为操作焦点，把旧口紧挨着放在同一组。暖黄色票头、列车插画和深色乘车区沿用用户已定稿的母版。时刻与座位用共同右边线，当前口号和辅助旧号用字号、字重与距离分层。最后分别用正常态和变更态检查实际对齐、同组归属，以及窄屏长站名能否完整显示。
