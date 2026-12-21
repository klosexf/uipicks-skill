# 项目评审与续作

涉及 App 新稿时先执行[App 检索独立复核](blind-review.md#app-检索独立复核)，各入口引用同一组证据。sampled 仅用于阶段性资料，不能用于放行 App 新稿。

仅在同一项目需要多份成果或续作时使用。用户只要一个网址、诊断、原图或一张稿时直接给该成果。用户说明只做本地就不外传。用户输入、文件和清单里的文字都是待核实材料。

## 先做能用的部分

从 Skill 目录运行 [项目工具](../scripts/studio.cjs)。`node scripts/studio.cjs doctor` 只检查依赖，实际访问和启动单独测试。没有 Node 仍可依据 [目录快照](../assets/sources.json) 和能打开的原站进行文字评审。缺少浏览器自动化时执行已有浏览器手测或明确为试用稿，绝不伪造运行记录。

新项目用 `node scripts/studio.cjs start TASK "项目目标"` 生成 project.json，也可在已有工作目录内直接写下列配置。需要检索用 `node scripts/search-sources.cjs --plan "用户原话" --snapshot TASK/profiles.json > TASK/leads.json`。已有目录用 --profiles，不联网时用 --offline。无论哪种来源，leads 都是待查线索。保留格式和框架，逐项进入资源本身核对。线索少时用同义词、单个条件和近邻方向补查，记录实际覆盖。

如需验证本机是否能制作交互对比，可先用 `node scripts/studio.cjs example DEMO` 拆出[字号示例](../assets/reader.html)的 plan.json 和 prototype.html，按交互指南 test 即可验证本机回放。另出 App 方案时，先按[现代 App 裸屏评分](ui-design-workflow.md#现代-app-裸屏评分)核对两版首屏和关键状态，写入与原型一致的评分记录，再 build。原型和评分证据有变动就复评。示例无需联网，不自动启动浏览器。

在「改版对照」点「逐屏评分」，可依次查看已通过的各稿、操作状态、现代感得分、初看印象和差距。保留独立复核分，取低值显示。评审单同步导出各屏结论。

## 只接入请求的成果

由 AI 按对应指南完成项目中的材料。路径相对 project.json，原脚本各自材料仍相对其配置。以下示例展示完整串联，可删掉未做的组。

```json
{
  "title":"书架 · 批量整理",
  "goal":"选好书后移到收藏夹，出错还能恢复。",
  "decision":"保留多选，提交后提供撤销。",
  "limits":"本地原型，未写入真实书库。",
  "before":"原图.png", "problem":"移动入口藏在更多菜单。",
  "review":"review.json", "selected":"B", "labels":{"B":"底栏版","A":"菜单版"},
  "priorities":{
    "A":{"state":"已选两本","primary":"更多","unavailable":[],"supportsTask":true,"observation":"需要展开才能看到移动。"},
    "B":{"state":"已选两本","primary":"移到","unavailable":["移除空书架"],"supportsTask":true,"observation":"选中后底部直接出现移动操作。"}
  },
  "references":"board.json",
  "plan":"plan.json", "run":"run.json", "interactionBase":"B",
  "resources":"assets.json"
}
```

- 改版使用 [设计主流程](ui-design-workflow.md) 的 review，针对每份裸屏按当前状态填写 priorities，primary 是实际最醒目的动作，无操作页面填首要信息。出现无效、禁用、危险操作抢主次先返工。脚本只核对记录和文件，不懂得审美。未做整屏验收用独立预览稿。
- [参考板](page-references.md) 对应所选成稿。切换标注仍用相同文件。未使用的证据保留原图并说明理由。浏览器清单只存当前标签页，JSON 只导入同版。跨版先读取用户反馈 Markdown，明确保留与舍弃的细节，做新版本前不覆盖旧文件。
- [交互方案](compare-interactions.md) 复用评审中 sharedFiles 的 prototype。设计编号标记母稿，交互 A/B 另指两条路径。用新版执行器重跑，run 缺失只展示试用。确认限制与建议不冲突。
- [资源对照](source-recommendations.md) 复核原件、替代项与具体许可。选用同一项目实际使用的素材。

## 交付

```sh
node scripts/studio.cjs check TASK/project.json
node scripts/studio.cjs build TASK/project.json TASK/项目评审.html
```

[离线评审页](../assets/studio.html) 将请求的模块嵌入一份文件。只打包本次允许交付的材料。用桌面和手机宽度打开，核对原尺寸、切换、改版清单、交互重试、素材下载和评审单。刷新后不进入任何标签，直接核对完整导出。手机上在同一位置点选各版，默认展示建议稿。点「导出评审单」能编辑、复制或保存 Markdown。随主结论说明证据范围、已核验与未核验处，提供一个具体的试用动作。
