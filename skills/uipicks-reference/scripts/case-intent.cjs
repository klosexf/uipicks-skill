'use strict';

// The CLI and /api/cases?mode=smart share this policy. No model, item IDs,
// hand-picked ranks or data from outside the public listing are needed.
const fold = text => (text || '').normalize('NFKC').toLowerCase().trim();
const compact = text => fold(text).replace(/[\s·，,。！？?!.、:：-]+/gu,'');
const pageSize = 50;
const subjects = [
  ['AI 输入框', /(?:ai|智能|聊天|对话|消息|提问|提示词|多模态)(?:聊天|对话)?(?:输入框|输入栏|输入区|提问框|框)|(?:ai|chat|prompt) (?:input(?: box)?|composer|box)/i],
  ['登录页', /(?:登录|登陆)(?:页面|页|界面|表单)?|(?:login|sign[ -]?in)(?: page| form)?/i],
  ['注册页', /注册(?:页面|页|界面|表单)?|(?:sign[ -]?up|registration)(?: page| form)?/i],
  ['定价', /(?:订阅)?(?:套餐定价|定价|价格表|价格|套餐)(?:方案|区块|模块|表格|区域|卡片|卡|表|区|页)?|pricing(?: (?:table|section|cards?))?/i],
  ['点击涟漪', /(?:手指|鼠标)?(?:点击|点按|按下去|按下|一按|一点|点一下|轻触)?(?:就|会)?(?:有|出现|产生|扩散)?(?:水波纹?|水纹|波纹|涟漪)(?:效果|动效|动画)?|(?:click )?ripple(?: effect)?/i],
  ['鼠标跟随', /(?:跟随|跟着|追踪)(?:鼠标|光标|指针)(?:移动|走)?|(?:光标|指针|鼠标)(?:跟随|追踪)|cursor following/i],
  ['文件上传', /文件上传|上传文件|上传组件|file upload/i],
  ['搜索框', /搜索框|搜索栏|搜索输入框|search (?:box|bar)/i],
  ['侧边栏', /侧边栏|侧栏|sidebar/i],
  ['输入框', /输入框|输入栏|输入区|文本框/],
  ['按钮', /按钮|按键|button/i],
  ['卡片', /卡片|card/i],
  ['表格', /表格|数据表|data table/i]
];
// A qualifier can only be relaxed in the retrieval text. Evidence for it must
// still be present in the candidate's title or operation hint on recovery.
const features = [
  ['附件', /(?:添加|附加|上传|发送|带|加|发|传)?(?:附件|文件)|attach(?:ments?| files?)|file upload/i, /附件|文件上传|上传文件|attach(?:ment| files?)|file upload/i],
  ['切换模型', /(?:切换|选择|选|换)(?:ai)?模型|模型(?:切换|选择器?)|model (?:picker|switcher)/i, /(?:切换|选择|换)模型|模型(?:选择|切换)|model (?:picker|switcher)/i],
  ['图文', /图文(?:混排|卡片)?|(?:带图(?!片)|插图|图片|插画|配图|大图|图和文字)|(?:with )?(?:an? )?(?:image|illustration)/i, /图文|插画|图片|配图|插图|image|illustration/i],
  ['左右分栏', /左右(?:分栏|两栏|布局)|双栏|两栏|分屏|two[ -]column/i, /分栏|双栏|两栏|左右|two[ -]column/i],
  ['邮箱', /电子邮箱|电子邮件|邮箱|e-?mail/i, /邮箱|邮件|e-?mail/i],
  ['文字', /文字|文本|字母|text/i, /文字|文本|字母|text/i],
  ['社交登录', /社交(?:账号|帐号)?|第三方(?:账号|帐号)?|social/i, /社交|第三方|social/i],
  ['月付', /按月(?:付费|支付|付款|计费)?|月付|monthly/i, /月付|按月|monthly/i],
  ['年付', /按年(?:付费|支付|付款|计费)?|年付|yearly|annual(?:ly)?/i, /年付|按年|yearly|annual/i],
  ['拖拽', /拖拽|拖放|拖动|drag(?: and drop)?/i, /拖拽|拖放|拖动|drag/i],
  ['可折叠', /展开收起|收起展开|折叠|collapsible/i, /折叠|展开|收起|collaps/i],
  ['悬停', /(?:鼠标)?悬停|鼠标移入|hover/i, /悬停|移入|hover/i]
];
const commands=/^(?:麻烦|请|帮我|给我|我要|想要|推荐|找一下|找找|查一下|搜索一下|查找|找个|找|看一下|看看|来|一个|几个|一款|一种|一套|一些|show me |find |a |an )+/i;
const staticWant=/截图|录屏|静态图|静态预览|screenshot|\bvideo\b/i;
const facets={
  tech:/\b(?:react native|react(?! bits\b)|swiftui|vue|astro|angular|web components)\b/i,
  platform:/\b(?:ios|web(?! components\b))\b/i
};
const demoWant=/能点击|可操作|能操作|能交互|可交互|可以交互|可点按|可点击|能点|可试用|能试用|可以试用|可体验|互动演示|可以操作|能直接操作|interactive/i;
const refusal=/不要|不想|不需要|不允许|不可以|无需|不加|不带|不含|不提供|不上传|不添加|不能|无须|排除|禁止|不支持|没有|不可|别用|除了|without|\b(?:not|no|except|exclude)\b/i;
function analyze(text,filters={}) {
  const original=fold(text);
  const preference=staticWant.test(original)?'visual':'interactive';
  const alternatives=[];
  const needs=[];
  const output={subject:null,features:[],preference,alternatives};
  if(!original || refusal.test(original))return {...output,preference:'original'};
  const add=word=>{
    const normal=word.replace(/\s+/g,' ').trim();
    if(normal && fold(normal)!==original && !alternatives.includes(normal) && alternatives.length<2) alternatives.push(normal);
  };
  const cleaned=original.replace(commands,'').trim();
  // Decompose only requests we can fully account for. A brand, exclusion,
  // unsupported style, platform or access requirement is never silently dropped.
  let rest=cleaned.replace(/([一-鿿])\s+(?=[一-鿿]|ai)/gi,'$1').replace(/ai\s+(?=[一-鿿])/gi,'ai');
  const inferred={};
  for(const [key,rule] of Object.entries(facets)){
    const value=rest.match(rule)?.[0];
    if(!value)continue;
    if(filters[key] && fold(filters[key])!==value)return {...output,preference:'original',conflict:key};
    if(!filters[key])inferred[key]=value;
    rest=rest.replace(rule,' ');
  }
  const found=subjects.find(([,pattern])=>pattern.test(rest));
  if(found){
    output.subject=found[0];
    rest=rest.replace(found[1],' ');
  }
  for(const feature of features){
    if(!feature[1].test(rest))continue;
    needs.push(feature[0]);
    rest=rest.replace(feature[1],' ');
  }
  if(output.subject==='点击涟漪'&&/按钮|按键|button/i.test(rest)){
    needs.push('按钮');
    rest=rest.replace(/按钮|按键|button/i,' ');
  }
  if(!output.subject && needs.some(key=>key==='月付'||key==='年付'))output.subject='定价';
  output.features=needs;
  const explicitDemo=demoWant.test(rest);
  const unknown=rest.replace(demoWant,' ').replace(staticWant,' ').replace(/(?:支持|可在|可用|可以|能够|能|允许|可以做|带有|具有|包含|带|有|提供|切换|选择|之间|和|与|或|且|并且|而且|同时|并|还|都|会|可|的|一个|一款|这种|那种|样式|布局|效果|功能|with|and|that supports|supports|[\s,，、。！？?!/]+)/gi,'');
  if(!unknown && output.subject){
    if(Object.keys(inferred).length)output.inferred=inferred;
    if(preference==='visual')output.requirePreview=/录屏|video/i.test(original)?'video':'image';
    const core=output.subject;
    if(needs.length){
      const vocabulary={'附件':'附件栏','切换模型':'模型选择器'};
      add([core,...needs.map(w=>vocabulary[w]||w)].join(' '));
    }
    add(core);
    if(explicitDemo)output.requirePreview='demo';
  }
  if(unknown && output.subject)output.unparsed=unknown;
  if(!alternatives.length && cleaned!==original && cleaned.length>=2 && preference!=='visual')add(cleaned);
  return output;
}

function evidence(item,plan){
  const text=[item.title,item.tip].filter(Boolean).join(' ');
  return plan.features.filter(key=>{
    const pattern=features.find(f=>f[0]===key)?.[2] || /按钮|按键|button/i;
    const denied=text.split(/[，。；,.;]/u).some(part=>
      /(?:不支持|不可|无法|不能|不提供|不允许|未提供|没有|without|\bno\b)/i.test(part) && pattern.test(part));
    return !denied && pattern.test(text);
  });
}
function order(items,plan,q){
  if(plan.preference==='original'||!q)return items;
  const literal=compact(q);
  const exact=items.filter(i=>compact(i.title)===literal);
  const subject=subjects.find(([name])=>plan.subject===name);
  // Preserve a unique exact title, and only promote within the local relevance
  // neighbourhood. Prefer native demos over an untested embed or a still.
  const scores=items.map((item,index)=>{
    const preview=item.previewType;
    const visual=['image','video','cover','layout'].includes(preview);
    const title=compact(item.title);
    const topical=title.includes(literal) || (subject && subject[1].test(title));
    const demoBoost=topical?16:plan.subject?3:6;
    const format=plan.preference==='visual'?(visual?10:0):preview==='demo'?demoBoost:preview==='embed'?3:0;
    const hits=evidence(item,plan).length;
    const cue=title.includes(literal);
    const score=hits*9+format+(cue?2:0)-index;
    return {item,index,score:exact.length===1&&item===exact[0]?Infinity:score};
  });
  return scores.sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.item);
}

// Use fixed windows independent of the requested page size. Different limits
// and offsets therefore cannot repeat or lose IDs after reranking.
async function discover({q='',offset=0,limit=10,filters={}},fetchPage) {
  const intent=analyze(q,filters),attempts=[];
  let catalogVersion,base;
  async function load(text,start){
    const page=await fetchPage(text,start,pageSize,intent.inferred);
    if(!page.catalogVersion || (catalogVersion && page.catalogVersion!==catalogVersion))
      throw Error('目录版本已变更，请先核对各路数据的版本。');
    catalogVersion=page.catalogVersion;
    if(!base)base=page;
    attempts.push({q:text,offset:start,total:page.total});
    return page;
  }
  let results=[],total=0,matchedQuery=null,clipped=false;
  for(const text of [q,...intent.alternatives]){
    const fallback=text!==q;
    const narrow=(fallback && intent.features.length>0) || !!intent.requirePreview;
    const start=narrow?0:offset-offset%pageSize;
    const first=await load(text,start);
    if(!first.total)continue;
    let rows=order(first.results,intent,text);
    total=first.total;
    if(narrow){
      rows=rows.filter(item=>evidence(item,intent).length===intent.features.length &&
        (!intent.requirePreview || item.previewType===intent.requirePreview));
      attempts.at(-1).supported=rows.length;
      clipped ||= first.total>first.results.length;
      total=rows.length;
      if(!total)continue;
    }else if(offset+limit>start+pageSize && total>start+pageSize && offset<total){
      const next=await load(text,start+pageSize);
      if(next.total!==total)throw Error('翻页时目录数量发生变化。');
      rows=rows.concat(order(next.results,intent,text));
    }
    results=rows.slice(offset-start,offset-start+limit);
    matchedQuery=total?text:null;
    break;
  }
  const search={intent,attempts,matchedQuery,recovered:matchedQuery!==null&&matchedQuery!==q,
    ...(clipped?{partialEvidence:true}:{}),window:pageSize,
    matches:results.map(i=>({id:i.id,previewType:i.previewType||'unknown',evidence:evidence(i,intent)}))};
  const next=offset+limit<total?'/api/cases?'+new URLSearchParams({
    ...(q?{q}:{}),...(base.kind?{kind:base.kind}:{}),...base.filters,mode:'smart',limit,offset:offset+limit
  }):null;
  return {...base,query:q,offset,limit,total,next,results,search};
}
module.exports={analyze,discover,pageSize};
