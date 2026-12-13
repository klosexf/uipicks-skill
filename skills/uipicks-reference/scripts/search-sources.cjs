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
    if (matchKind==='route') relevant=matchingRoutes.filter(r=>r.matchKind==='route');
    if (matchKind==='description') {
      const entrances=matchingRoutes.filter(r=>/目录|分类|首页|浏览.{0,5}库/.test(r.purpose));
      if (entrances.length) relevant=entrances;
    }
    hits.push({...source,score:identity?100:score,matchingRoutes:relevant,...(query?{matchKind:matchKind || 'identity'}:{})});
  }
  return hits.sort((a,b)=>b.score-a.score || Number(eligible(b))-Number(eligible(a)) ||
    Number(usableRoutes(b).some(r=>r.kind!=='browser'))-Number(usableRoutes(a).some(r=>r.kind!=='browser')) || a.name.localeCompare(b.name,'zh-CN'));
}
async function loadOnlineProfiles() {
  const url='https://www.uipicks.top/ai/source-profiles.json';
  let response;
  try {
    response=await fetch(url,{signal:AbortSignal.timeout(15000)});
  } catch {
    // System curl also honors desktop proxy settings and the OS certificate store.
    const {execFile}=require('node:child_process');
    const run=require('node:util').promisify(execFile);
    try {
      const {stdout}=await run('curl',['--fail','--silent','--show-error','--location','--proto','=https','--proto-redir','=https','--max-time','20',url],{maxBuffer:4*1024*1024});
      return JSON.parse(stdout);
    } catch {
      throw Error('无法读取在线来源目录。请用网页工具读取 '+url+'，再用 --profiles 指向下载的 JSON。');
    }
  }
  if(!response.ok) throw Error('读取在线来源目录失败：HTTP '+response.status);
  return response.json();
}
// A fallback can suggest sources to inspect, never promote a category to an exact hit.
function discover(data, params) {
  const hits=rankedSources(data, params);
  if(hits.length || !params.query || params.site) return {hits};
  const restricted=data.sources.filter(s=>!eligible(s) && sameIdentity(s,params.query))
    .map(({name,id,access})=>({name,id,reason:access?.anonymousScope || '未核实匿名入口'}));
  if(restricted.length) return {hits,restricted};
  const q=normalize(params.query);
  const suggestions=[];
  const suggest=(filters,reason)=>{
    const matches=rankedSources(data,filters);
    if(matches.length) suggestions.push({filters,reason,total:matches.length,examples:matches.slice(0,5).map(s=>s.name)});
  };
  const short=q.replace(/(?:的)?(?:界面|页面|样式|实例|案例|设计图|参考图)$/,'').trim();
  if(short && short!==q)suggest({...params,query:short},'缩短描述后复查');
  const ios=/ios|iphone|苹果手机/.test(q), android=/android|安卓/.test(q);
  const platforms=params.platform?[params.platform]:ios||android?[...(ios?['ios']:[]),...(android?['android']:[])]:
    /手机|移动端|app|徒步|路线|弹层|筛选/.test(q)?['ios','android']:[undefined];
  const material=params.material || (/图标/.test(q)?'icons':/配色/.test(q)?'palettes':/旋钮|组件|表格|弹层|抽屉/.test(q)?'components':'screens');
  for(const platform of platforms){
    const filters={...params,query:'',material};
    if(platform)filters.platform=platform;
    suggest(filters,'按平台与素材类型进入原站，用原需求逐件核对');
  }
  return {hits,suggestions};
}
async function main(argv) {
  const {values,positionals}=require('node:util').parseArgs({args:argv,allowPositionals:true,options:
    Object.fromEntries(['profiles','site','limit','offset','method',...Object.keys(facets)].map(key=>[key,{type:'string'}]))});
  const query=positionals.join(' ').trim(), limit=Number(values.limit ?? 10), offset=Number(values.offset ?? 0);
  if ((!query && !values.site && !Object.keys(facets).some(k=>values[k]) && !values.method) || [...query].length>200 ||
      !Number.isSafeInteger(limit) || limit<1 || limit>50 || !Number.isSafeInteger(offset) || offset<0) throw Error('需要查询词或筛选条件。limit 为 1–50，offset 为非负整数。');
  let data;
  if (values.profiles) data=JSON.parse(require('node:fs').readFileSync(values.profiles,'utf8'));
  else data=await loadOnlineProfiles();
  for (const [key,facet] of Object.entries({...facets,method:'methods'})) {
    if(values[key] && !Object.hasOwn(data.labels[facet],values[key])) throw Error('无效的 '+key+' 筛选');
  }
  const {hits,...fallback}=discover(data,{...values,query});
  console.log(JSON.stringify({query,...fallback,checkedAt:data.checkedAt,total:hits.length,nextOffset:offset+limit<hits.length?offset+limit:null,
    sources:hits.slice(offset,offset+limit).map(s=>({id:s.id,name:s.name,url:s.url,matchKind:s.matchKind,summary:s.summary,routes:s.matchingRoutes.map(r=>({url:r.url,purpose:r.purpose,matchKind:r.matchKind,scopes:r.scopes})),access:s.access}))},null,2));
}
if(typeof module!=='undefined' && module.exports) {
  module.exports={discover,rankedSources,usableRoutes,eligible};
  if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
}
