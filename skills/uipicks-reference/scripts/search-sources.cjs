'use strict';

// The downloadable Skill and the website use the same read-only source matcher.
const facets = {material:'materials', scene:'scenes', platform:'platforms', framework:'frameworks', output:'outputs'};
const normalize = text => String(text || '').normalize('NFKC').toLowerCase().trim();
const compact = text => normalize(text).replace(/[^\p{L}\p{N}]+/gu, '');
const segmenter = new Intl.Segmenter('zh', {granularity:'word'});
const phrases = [
  [/react[ -]native/gi,'react-native'],
  [/转动时有阻力|转起来有阻力|转动有阻力|带阻力|(?:带|有)?阻尼感|(?:有)?阻力/g,'阻尼'],
  [/转动旋钮时(?:会)?感觉到|旋钮转动时(?:会)?感觉到/g,'旋钮 '],
  [/切来切去|来回滑动切换/g,'轮播'],
  [/液体玻璃|水玻璃|liquid glass/gi,'液态玻璃'],
  [/滑动切换的按钮|拨动按钮|toggle switch/gi,'开关'],
  [/左右滑动切换|横向滑动切换|左右滑动的卡片|走马灯/g,'轮播'],
  [/按下去|按下时|按下按钮/g,'按压'],
  [/金属质感|金属材质/g,'金属'],
  [/按行业分类|按行业找/g,'按行业'],
  [/弹回来|弹回去|弹回原位/g,'回弹'],
  [/进度回馈|操作回馈/g,'反馈'],
  [/悬停时|鼠标移上去|鼠标移到上面/g,'悬停'],
  [/后台管理|管理面板/g,'管理后台'],
  [/配色方案|颜色搭配/g,'配色'],
  [/源码|源代码|可复制的代码/g,'公开代码'],
  [/动起来的效果|微交互|微动效/g,'动效']
];
const filler = /我想(?:要)?|我需要|有没有|能不能|能否|帮我|给我|推荐|找一下|找一找|找个|找出|想找|寻找|看看|找|一个|一些|类似于|一样的|那种|那样的|用来|用于|最好是|可以|那种感觉/g;
const stops = new Set(['的','地','得','了','有','能','和','与','里','中','上','我','想','要','是','做','做个','看','给','像','带','带有','支持','提供','效果','网站','资源','参考一下']);
function queryTerms(input, labels) {
  let words = normalize(input);
  for (const [pattern,to] of phrases) words = words.replace(pattern,to);
  words = words.replace(filler,' ');
  const vocabulary = Object.entries(facets).flatMap(([,facet]) => Object.entries(labels[facet] || {}).map(([id,title]) => ({facet,id,title:normalize(title)})));
  const pieces = words.match(/[a-z0-9][a-z0-9_.+#-]*|[\p{Script=Han}]+/gu) || [];
  return pieces.flatMap(piece => {
    const exact = vocabulary.filter(v => v.id===piece || v.title===piece);
    if (exact.length) return [{word:piece,known:exact}];
    const segments = [...segmenter.segment(piece)].filter(s=>s.isWordLike && !stops.has(s.segment));
    return segments.map(({segment}) => ({word:segment,known:vocabulary.filter(v=>v.id===segment || v.title===segment || (segment.length>=2 && v.title.includes(segment)))}));
  });
}
function usableRoutes(source) {
  return (source.routes || []).filter(r=>r.verified===true && r.free===true && r.anonymous===true && r.scopes?.length && validUrl(r.url));
}
function validUrl(value) {
  try { const u=new URL(value); return ['http:','https:'].includes(u.protocol) && !u.username && !u.password; } catch { return false; }
}
function eligible(source) {
  return source.reviewStatus!=='unreachable' && source.materials?.length>0 && usableRoutes(source).length>0;
}
function sameIdentity(source, query) {
  const token=compact(query);
  if (!token) return false;
  if ([source.name,source.id,...(source.legacyIds || [])].some(value=>compact(value)===token)) return true;
  if (!validUrl(source.url)) return false;
  const host = new URL(source.url).hostname.replace(/^www\./,'');
  return normalize(query).replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/\/$/,'')===host;
}
function rankedSources(data, params, labels=data.labels) {
  const query=normalize(params.query);
  const identityQuery=query.replace(filler,' ').trim();
  const terms=queryTerms(query,labels);
  const filters=Object.entries(facets).filter(([key])=>params[key]);
  const restrictive=filters.length || params.method || terms.some(t=>t.known.length);
  const hits=[];
  for (const source of data.sources) {
    if (params.site && source.id!==params.site && !source.legacyIds?.includes(params.site)) continue;
    const available=eligible(source);
    if (!available && params.scope!=='all') continue;
    const identity=sameIdentity(source, query) || sameIdentity(source, identityQuery);
    const nameText=normalize([source.name,source.id].join(' '));
    const summary=normalize(source.summary);
    const matchingRoutes=[];
    let score=0, matchKind='';
    for (const route of usableRoutes(source)) {
      if (params.method && params.method!==route.kind) continue;
      const routeText=normalize([nameText,route.purpose,route.url,...(source.evidence || []).filter(e=>e.url===route.url).map(e=>e.title)].join(' '));
      const scoped=route.scopes.filter(scope=>filters.every(([key,facet])=>scope[facet]?.includes(params[key])));
      const matched=scoped.filter(scope=>!query || identity || (terms.length && terms.every(t=>t.known.length
        ? t.known.some(v=>scope[v.facet]?.includes(v.id))
        : routeText.includes(t.word))));
      let kind,rank,scopes;
      if (matched.length) {
        kind=identity?'identity':'route'; rank=identity?100:50; scopes=matched;
      } else if (scoped.length && !restrictive && terms.length && terms.every(t=>summary.includes(t.word))) {
        kind='description'; rank=20; scopes=scoped;
      } else continue;
      matchingRoutes.push({...route,scopes, ...(query?{matchKind:kind}:{})});
      if (rank>score) {score=rank;matchKind=kind;}
    }
    if (!matchingRoutes.length && !(params.scope==='all' && !filters.length && !params.method && (!query || identity || nameText.includes(query)))) continue;
    let relevant=matchingRoutes;
    if (query && matchKind==='route') relevant=matchingRoutes.filter(r=>r.matchKind==='route');
    if (matchKind==='description') {
      const entrances=matchingRoutes.filter(r=>/目录|分类|首页|浏览.{0,5}库/.test(r.purpose));
      if (entrances.length) relevant=entrances;
    }
    hits.push({...source,score:identity?100:score,matchingRoutes:relevant,...(query?{matchKind:matchKind || 'identity'}:{})});
  }
  return hits.sort((a,b)=>b.score-a.score || Number(eligible(b))-Number(eligible(a)) ||
    Number(usableRoutes(b).some(r=>r.kind!=='browser'))-Number(usableRoutes(a).some(r=>r.kind!=='browser')) || a.name.localeCompare(b.name,'zh-CN'));
}
const bundled=()=>require('node:path').join(__dirname,'../assets/sources.json');
function validateSnapshot(data){
  if(!data?.checkedAt||!data.labels?.materials||!Array.isArray(data.sources)||!data.sources.length||
     data.sources.some(s=>!s.id||!Array.isArray(s.routes)))throw Error('来源目录格式不完整');
  return data;
}
async function loadOnlineProfiles() {
  const url='https://www.uipicks.top/ai/source-profiles.json';
  let response;
  try {
    response=await fetch(url,{signal:AbortSignal.timeout(3500)});
  } catch {
    // System curl also honors desktop proxy settings and the OS certificate store.
    const {execFile}=require('node:child_process');
    const run=require('node:util').promisify(execFile);
    try {
      const {stdout}=await run('curl',['--fail','--silent','--show-error','--location','--proto','=https','--proto-redir','=https','--compressed','--max-time','5',url],{maxBuffer:4*1024*1024});
      return JSON.parse(stdout);
    } catch {
      throw Error('无法读取在线来源目录。请用网页工具读取 '+url+'，再用 --profiles 指向下载的 JSON。');
    }
  }
  if(!response.ok) throw Error('读取在线来源目录失败：HTTP '+response.status);
  return response.json();
}
// Keep explicit CLI constraints. Negated words are exclusions, never positive hints.
function intent(query=''){
  const excluded=[];
  // Consume only explicit lists of known constraints. A comma can begin a new positive request.
  const negative=/(?:不要|不是|不用|无需|不含|不想要|排除|别再|别|而非|不考虑|拒绝|除去|不接受|\bnot\b|\bexcept\b|\bwithout\b|\bno\b)(?:给我|给|用|推荐|想要|只给)?\s*/;
  const term=/(?:react[ -]?native|react(?:\.js)?|vue(?:\.js)?|svelte(?:kit)?|swiftui|three\.?js|mac\s?os|mac|windows|linux|watchos|ios|iphone|android|安卓|苹果手机|手机|移动端|网页|网站模板|web|figma|svg|插画|图标|模板|源码|动画|动效|付费|登录)/;
  const join=/\s*(?:、|和|与|以及|或者|或|及|还有|\/|&|\+|\band\b|\bor\b)\s*/;
  const item=term.source+'(?:\\s*v?\\d+(?:\\.\\d+)*)?';
  const list=new RegExp(negative.source+'('+item+'(?:'+join.source+item+')*)','g');
  const q=normalize(query).replace(list,(_,s)=>{
    excluded.push(...s.match(new RegExp(term.source,'g')));return ' '
  });
  const match=t=>[
    ['macos',/\bmac(?:\s?os)?\b|苹果电脑/],['windows',/\bwindows?\b|win(?:10|11)/],['linux',/\blinux\b/],
    ['watchos',/watchos|apple watch/],['ios',/ios|iphone|苹果手机/],['android',/android|安卓/],['web',/网页|\bweb\b/]
  ].filter(([,re])=>re.test(t)).map(([id])=>id);
  const blocked=match(excluded.join(' '));
  if(excluded.some(v=>['手机','移动端'].includes(v)))blocked.push('ios','android');
  // If a target is specified in a migration, the old stack describes the starting point.
  const context=/(?:原来|之前|此前|以前|原先|过去|旧版|老版|曾经|起初)/.test(q)
    ?q.split(/(?:这次|本次|现在|如今|接下来|新一版|新版|新项目|下一版|目前)/):[q];
  const segments=context.flatMap(part=>part.split(/(?:迁移|迁|转|切换|换|改|升级)(?:至|到|成|为|用)|(?:现在|新项目)(?:准备用|采用|用)|→|->|\b(?:switch|migrate)(?:d|ing)?\s+(?:from\s+[^,，;。]*?\s+)?to\b/i)).reverse();
  const platforms=match(segments.find(s=>match(s).length)||q).filter(id=>!blocked.includes(id));
  const frameworks=t=>[
    ['react-native',/react[\s-]*native/],['react',/react(?![\s-]*native)/],['vue',/vue/],
    ['swiftui',/swiftui/],['svelte',/svelte/],['threejs',/three\.?js/]
  ].filter(([,re])=>re.test(t)).map(([id])=>id);
  const blockedFrameworks=frameworks(excluded.join(' '));
  const active=frameworks(segments.find(s=>frameworks(s).length)||q);
  return {q,excluded,platforms,blocked,frameworks:active.filter(id=>!blockedFrameworks.includes(id)),blockedFrameworks}
}
// A fallback can suggest sources to inspect, never promote a category to an exact hit.
function discover(data, params) {
  const request=intent(params.query);
  const hits=request.excluded.length&&!params.site&&request.q.trim()?[]:rankedSources(data, params);
  if(hits.length || !params.query || params.site) return {hits};
  if(!request.q.trim()&&request.excluded.length)return {hits:[],excluded:request.excluded,notice:'仅含排除条件，请按需要的对象、平台或文件类型补查。'};
  const restricted=data.sources.filter(s=>!eligible(s) && sameIdentity(s,params.query))
    .map(({name,id,access})=>({name,id,reason:access?.anonymousScope || '未核实匿名入口'}));
  if(restricted.length) return {hits,restricted};
  const {q,excluded,blocked,blockedFrameworks}=request;
  const suggestions=[];
  const suggest=(filters,reason)=>{
    const matches=rankedSources(data,filters);
    if(matches.length) suggestions.push({filters,reason,total:matches.length,examples:matches.slice(0,5).map(s=>s.name)});
  };
  const short=q.replace(/(?:的)?(?:界面|页面|样式|实例|案例|设计图|参考图)$/,'').trim();
  if(short && short!==q)suggest({...params,query:short},'缩短描述后复查');
  const frameworks=params.framework?[params.framework]:request.frameworks.filter(v=>data.labels.frameworks?.[v]);
  const framework=frameworks[0];
  const material=params.material||(/图标|icons?\b/.test(q)?'icons':/插画|插图|illustration/.test(q)?'illustrations':
    /页面截图|真实截图|整屏|应用截图/.test(q)?'screens':/配色|色板|palette/.test(q)?'palettes':/模板|template/.test(q)?'templates':/组件|选择器|控件|旋钮|表格|弹层|抽屉|component|picker/.test(q)?'components':
    /动效|动画|motion/.test(q)?'motion':framework&&/源码|代码|实现/.test(q)?'components':'screens');
  const output=params.output||(/svg/.test(q)&&data.labels.outputs?.svg?'svg':
    /源码|源代码|代码|source code/.test(q)&&data.labels.outputs?.code?'code':
    /figma/.test(q)&&data.labels.outputs?.figma?'figma':undefined);
  // An app using portable assets need not pull its assets from a mobile UI gallery.
  const portable=['palettes','illustrations','icons'].includes(material)||output==='svg';
  const platforms=params.platform?[params.platform]:!portable&&request.platforms.length?request.platforms:
    !portable&&/手机|移动端|app|徒步|路线|弹层|筛选/.test(q)?['ios','android'].filter(x=>!blocked.includes(x)):[undefined];
  if(!params.material&&/字体库|中文字体|衬线字体|字库|font family/.test(q)&&!framework)return {hits,excluded,notice:'目录没有独立字体分类，需补查原始字库与许可。'};
  for(const platform of platforms)for(const fw of frameworks.length?frameworks:[undefined]){
    const filters={...params,query:'',material};
    if(fw)filters.framework=fw;
    if(output)filters.output=output;
    if(platform)filters.platform=platform;
    suggest(filters,'按已有条件进入原站，用原需求逐件核对');
  }
  return {hits,suggestions,...(excluded.length?{excluded}:{}),...(blockedFrameworks.length&&!framework?{notice:'框架仅有排除条件，入选前须逐项核对。'}:{})};
}
// The discovery pass only produces leads. Never count a site profile as a verified asset.
function researchPlan(data,params,result=discover(data,params)){
  const queue=new Map(),request=intent(params.query);
  function collect(sources){
    for(const s of sources){
      if(!eligible(s)) continue;
      const entry=queue.get(s.id)||{id:s.id,name:s.name,url:s.url,routes:[]};
      for(const {url,purpose,scopes} of s.matchingRoutes){
        if(!scopes.some(sc=>!['platforms','frameworks'].some(key=>{
          const blocked=key==='platforms'?request.blocked:request.blockedFrameworks;
          return sc[key]?.length&&sc[key].every(x=>blocked.includes(x))
        })))continue;
        if(!entry.routes.some(r=>r.url===url && r.purpose===purpose))entry.routes.push({url,purpose});
      }
      if(entry.routes.length)queue.set(s.id,entry);
    }
  }
  collect(result.hits);
  for(const suggestion of result.suggestions||[])collect(rankedSources(data,suggestion.filters));
  // Some icon catalogs advertise SVG in a verified route but do not tag that format.
  // Never loosen explicit CLI filters, and never label these leads as matches.
  if(!params.output&&!result.restricted&&/svg/i.test(request.q)&&/图标|icons?/i.test(request.q)&&(!params.material||params.material==='icons')){
    for(const source of rankedSources(data,{...params,query:'',material:'icons',framework:params.framework||request.frameworks[0]})){
      if(queue.has(source.id))continue;
      const routes=source.matchingRoutes.filter(r=>/svg/i.test(r.purpose+' '+(r.notes||'')));
      if(!routes.length)continue;
      collect([{...source,matchingRoutes:routes}]);
      if(queue.has(source.id))queue.get(source.id).reason='入口提及 SVG，缺少格式标签，须核对原件';
    }
  }
  return {query:params.query,checkedAt:data.checkedAt,filters:(result.suggestions||[]).map(s=>s.filters),excluded:request.excluded,notice:result.notice,status:'unverified',total:queue.size,leads:[...queue.values()]};
}
async function main(argv) {
  const {values,positionals}=require('node:util').parseArgs({args:argv,allowPositionals:true,options:
    {plan:{type:'boolean'},offline:{type:'boolean'},snapshot:{type:'string'},...Object.fromEntries(['profiles','site','limit','offset','method',...Object.keys(facets)].map(key=>[key,{type:'string'}]))}});
  const {plan,offline,snapshot}=values; delete values.plan;delete values.offline;delete values.snapshot;
  const query=positionals.join(' ').trim(), limit=Number(values.limit ?? 10), offset=Number(values.offset ?? 0);
  if ((!query && !values.site && !Object.keys(facets).some(k=>values[k]) && !values.method) || [...query].length>200 ||
      !Number.isSafeInteger(limit) || limit<1 || limit>50 || !Number.isSafeInteger(offset) || offset<0) throw Error('需要查询词或筛选条件。limit 为 1–50，offset 为非负整数。');
  const fs=require('node:fs');
  let data,source=values.profiles?'provided':offline?'bundled':'online';
  if(source==='online'){
    try{data=validateSnapshot(await loadOnlineProfiles())}
    catch{source='fallback'}
  }
  if(!data)data=validateSnapshot(JSON.parse(fs.readFileSync(values.profiles||bundled(),'utf8')));
  if(source==='fallback')console.error('在线读取失败，已使用包内 '+data.checkedAt+' 的目录。入口需重新核对。');
  if(snapshot)fs.writeFileSync(snapshot,JSON.stringify(data)+'\n',{flag:'wx'});
  const catalog={source,checkedAt:data.checkedAt,sites:data.sources.length};
  for (const [key,facet] of Object.entries({...facets,method:'methods'})) {
    if(values[key] && !Object.hasOwn(data.labels[facet],values[key])) throw Error('无效的 '+key+' 筛选');
  }
  const result=discover(data,{...values,query});
  if(plan){
    if(values.limit||values.offset)throw Error('--plan 输出全部去重线索，不接受 limit 或 offset');
    console.log(JSON.stringify({...researchPlan(data,{...values,query},result),catalog},null,2));
    return;
  }
  const {hits,...fallback}=result;
  console.log(JSON.stringify({query,catalog,...fallback,checkedAt:data.checkedAt,total:hits.length,nextOffset:offset+limit<hits.length?offset+limit:null,
    sources:hits.slice(offset,offset+limit).map(s=>({id:s.id,name:s.name,url:s.url,matchKind:s.matchKind,summary:s.summary,routes:s.matchingRoutes.map(r=>({url:r.url,purpose:r.purpose,matchKind:r.matchKind,scopes:r.scopes})),access:s.access}))},null,2));
}
if(typeof module!=='undefined' && module.exports) {
  module.exports={discover,rankedSources,usableRoutes,eligible,researchPlan};
  if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
}
