'use strict';

// Use the existing public catalogue. The same policy also runs server-side for
// callers without Node. Keeping the client independent allows staggered releases.
const {analyze,discover,pageSize} = require('./case-intent.cjs');
const {parseArgs} = require('node:util');
const production = 'https://www.uipicks.top';
const kinds = ['component', 'block', 'template', 'motion'];
const validId = id => typeof id === 'string' && /^[A-Za-z0-9-]{1,128}$/.test(id);
const options = {
  ...Object.fromEntries(['base-url','id','kind','tech','platform','source','limit','offset'].map(name=>[name,{type:'string'}])),
  raw:{type:'boolean'}, plan:{type:'boolean'}, compose:{type:'boolean'}, part:{type:'string', multiple:true}
};

function plan(args) {
  const {values, positionals} = parseArgs({args, options, allowPositionals:true});
  const {'base-url':base=production, id, plan:dryRun, compose, raw, part=[], kind, ...filters} = values;
  const host = new URL(base);
  if (host.username || host.password || host.pathname!=='/' || host.search || host.hash ||
      (host.origin!==production && !(host.protocol==='http:' && ['127.0.0.1','localhost','[::1]'].includes(host.hostname)))) {
    throw Error('--base-url 只接受 UIPicks 正式站或本机 HTTP 测试服务。');
  }
  const endpoint = host.origin+'/api/cases';
  const q = positionals.join(' ').trim();
  if (id!==undefined) {
    if (!validId(id) || q || kind!==undefined || part.length || compose || Object.keys(filters).length)
      throw Error('--id 需要单个案例 ID，详情查询不能同时带关键词或筛选。');
    return {dryRun, id, queries:[{url:endpoint+'/'+id}]};
  }
  for (const [key,value] of Object.entries(filters)) {
    if (!value.trim() || /[\x00-\x1f\x7f]/.test(value)) throw Error('--'+key+' 需要有效筛选值。');
    if (key==='limit' || key==='offset') {
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(+value) || key==='limit' && (+value<1 || +value>50))
        throw Error('limit 为 1–50 的整数，offset 为非负整数。');
    }
  }
  if ((part.length && q) || (kind!==undefined && (compose || part.length)))
    throw Error('--part 自带类型和短词。--kind 仅用于单路检索。');
  if (!q && !part.length && kind===undefined && !filters.tech && !filters.source && !filters.platform)
    throw Error('请给出查询词、类型或筛选条件。以 --id 查详情，以 --part 类型:短词 组合。');
  const queries = new Map();
  function add(type, text) {
    if (type!==undefined && !kinds.includes(type)) throw Error('类型可选 '+kinds.join('、')+'。');
    if ([...text].length>200 || /[\x00-\x1f\x7f]/.test(text)) throw Error('请用 200 字以内的公开短词。');
    const params = {...(text && {q:text}), ...(type && {kind:type}), ...filters};
    const url = endpoint+'?'+new URLSearchParams(params);
    queries.set(url, {...params, url});
  }
  if (part.length) {
    for (const entry of part) {
      const match = /^([^:]+):(.+)$/u.exec(entry);
      if (!match || !match[2].trim()) throw Error('每个 --part 需要 类型:短词，如 block:定价。');
      add(match[1].trim(),match[2].trim());
    }
  } else if (compose) {
    for (const type of kinds) add(type,q);
  } else add(kind,q);
  return {dryRun, raw, compose:!!compose || !!part.length, queries:[...queries.values()]};
}

async function read(query,id,request) {
  const response = await request(query.url, {
    headers:{accept:'application/json'}, redirect:'error', signal:AbortSignal.timeout(15000)
  });
  if (!response.ok) throw Error('HTTP '+response.status);
  const result = await response.json();
  const valid = item => validId(item?.id) && typeof item.title==='string' && item.title.trim() && kinds.includes(item.kind);
  if (result?.schemaVersion!==1 || (id
    ? !valid(result.case) || result.case.id!==id
    : !Array.isArray(result.results) || result.results.length>50 || !result.results.every(valid) ||
      !Number.isSafeInteger(result.total) || result.total<result.results.length ||
      result.offset!==Number(query.offset || 0) || !Number.isSafeInteger(result.limit) || result.limit<1 || result.limit>50))
    throw Error('未收到匹配的案例数据，请检查接口版本或查询条件。');
  // Keep local previews on the explicitly selected test server. Publisher
  // URLs are external evidence and must never be rewritten.
  const target = new URL(query.url).origin;
  if (target!==production) {
    for (const item of id?[result.case]:result.results) {
      for (const key of ['previewUrl','detailUrl','coverUrl']) {
        if (item[key]?.startsWith(production+'/')) item[key]=target+item[key].slice(production.length);
      }
    }
  }
  return result;
}

function windowRequest(query,q,offset,limit,inferred){
  const u=new URL(query.url);
  for(const [key,value] of Object.entries(inferred||{}))u.searchParams.set(key,value);
  u.searchParams.set('q',q);
  u.searchParams.set('limit',limit);
  u.searchParams.set('offset',offset);
  return {...query,q,offset,limit,url:u.href};
}

async function run(args, request=globalThis.fetch) {
  const {dryRun,raw,compose,id,queries} = plan(args);
  const smart=query=>!raw&&!id&&!!query.q;
  if (dryRun) return {status:'planned',queries:queries.map(query=>{
    if(!smart(query))return query;
    const intent=analyze(query.q,query);
    const start=Math.floor(Number(query.offset||0)/pageSize)*pageSize;
    const firstRequest=windowRequest(query,query.q,intent.requirePreview?0:start,pageSize,intent.inferred).url;
    return {...query,intent,firstRequest};
  })};
  const searches = [], items = new Map();
  for (const query of queries) {
    let attempted=query;
    const requests=[];
    try {
      const page = smart(query)?await discover({
        q:query.q,offset:Number(query.offset||0),limit:Number(query.limit||10),filters:query
      },async (text,offset,limit,inferred)=>{
        attempted=windowRequest(query,text,offset,limit,inferred);
        requests.push(attempted.url);
        return read(attempted,undefined,request);
      }):await read(query,id,request);
      if(page.search)page.search.attempts.forEach((step,i)=>{step.url=requests[i]});
      if (!compose) return {...page,status:'unverified',requestUrl:requests[0]||query.url};
      const {results,total,limit,offset,next} = page;
      if (searches.length && page.catalogVersion!==searches[0].catalogVersion)
        throw Error('目录版本已变更，请先核对各路数据的版本。');
      searches.push({...query,catalogVersion:page.catalogVersion,total,limit,offset,next,ids:results.map(item=>item.id),...(page.search?{search:page.search}:{})});
      for (const item of results) if (!items.has(item.id)) items.set(item.id,item);
    } catch (error) {
      // A missing endpoint is not an empty result. Keep successful pages and stop on failure.
      const diagnostic = error instanceof SyntaxError ? '响应不是 JSON' : error.message;
      return {
        status:searches.length?'partial':'unavailable',error:diagnostic,
        failed:attempted,original:query,requests,pending:queries.slice(searches.length+1),searches,results:[...items.values()],
        fallback:{directory:production+'/ai/directory.html', script:'scripts/search-sources.cjs', snapshot:'assets/sources.json',
          note:'本次查询未完成。先核对请求、ID 和访问条件，可改查来源网站并打开原作。来源线索和已取候选均待核验。'}
      };
    }
  }
  return {status:'unverified',searches,uniqueFetched:items.size,results:[...items.values()]};
}

module.exports = {plan,run};
if (require.main===module) {
  run(process.argv.slice(2)).then(output=>{
    console.log(JSON.stringify(output,null,2));
    if (output.error) process.exitCode=1;
  }).catch(error=>{
    console.error(JSON.stringify({status:'invalid',error:error.message}));
    process.exitCode=2;
  });
}
