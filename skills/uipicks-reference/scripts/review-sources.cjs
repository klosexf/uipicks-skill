'use strict';
// One record per catalog entry. Visits, visual evidence and selection are different measures.
const fs=require('node:fs');
const list=a=>Array.isArray(a)?a.filter(x=>x && typeof x==='object'):[];
const text=s=>typeof s==='string'&&!!s.trim();
function host(u){try{return new URL(u).hostname.toLowerCase().replace(/^www\./,'')}catch{return ''}}
const uiTypes=new Set(['screens','websites','flows','templates','motion','components','blocks']);
const visual=s=>s?.materials?.some(m=>uiTypes.has(m));
function plan(snapshot,platform){
  const rows=[],unavailable=[];
  for(const site of snapshot.sources){
    if(!site.eligible){unavailable.push({id:site.id,reason:site.access?.anonymousScope||site.reviewStatus});continue}
    const role=visual(site)?(site.platforms?.includes(platform)?'core':'adjacent'):'support';
    rows.push({id:site.id,role,status:'pending',reason:'',searchIds:[],caseIds:[]});
  }
  return {checkedAt:snapshot.checkedAt,conclusion:'sampled',rows,unavailable};
}
const targets={searched:8,libraries:5,images:100,designs:50,qualified:12,maxShare:.4};
function reviewSources(report,snapshot){
  const sites=new Map(list(snapshot?.sources).filter(s=>s.eligible).map(s=>[s.id,s]));
  const rows=list(report.coverage?.rows),roles=new Map(rows.map(r=>[r.id,r.role]));
  const query=new Map(list(report.searches).map(s=>[s.id,s]));
  const decisions=new Map(list(report.recommendations).map(r=>[r.candidateId,r]));
  const problems=[],todo=[],fail=(code,message)=>problems.push({code,path:'coverage',message});
  const fmt=(n,min,what)=>{if(n<min)fail('search-depth',what+' '+n+'/'+min+'，还差 '+(min-n))};
  const registry=new Map(),seen=new Set(),images=new Set(),originals=new Set(),missing=[],unclassified=[];
  const supplements=[];
  const tracks={functional:[],aesthetic:[]},selected={functional:[],aesthetic:[]};
  function group(id){
    const site=sites.get(id),key=host(site?.url)||id;
    if(!registry.has(key))registry.set(key,{site:key,ids:new Set(),deep:false,images:0,originals:0,qualified:0,selected:0,initial:0,challenge:0});
    const item=registry.get(key);item.ids.add(id);return item;
  }
  // Old reports get a diagnostic count, never implicit credit for a style or icon visit.
  function allowed(id){
    const role=roles.get(id);
    if(role && !['core','adjacent'].includes(role))return false;
    return !snapshot||(sites.has(id)&&visual(sites.get(id)));
  }
  for(const r of rows){
    if(!['core','adjacent','support','excluded'].includes(r.role)){unclassified.push(r.id);continue}
    if(['core','adjacent'].includes(r.role)){
      const searches=list(report.searches).filter(s=>s.sourceId===r.id);
      const deep=searches.some(s=>s.status==='ok'&&s.depth==='results'&&
        (!snapshot||host(s.url)===host(sites.get(r.id)?.url))&&
        (s.resultUrls?.some?.(u=>host(u))||text(s.emptyReason)));
      const blocked=r.status==='access-limited'&&searches.some(s=>s.status==='blocked'&&text(s.note));
      if(!allowed(r.id)){fail('wrong-source','该目录来源不提供界面素材 '+r.id);continue}
      if(deep)group(r.id).deep=true;
      else if(!blocked)todo.push({id:r.id,role:r.role,action:r.status==='pending'?'进入原站查同题作品':'从入口深入分类或作品，记录结果或零命中理由'});
    }
  }
  if(!rows.length||unclassified.length)fail('source-plan','缺少按任务分类的来源计划，先运行 review-sources.cjs 建表并逐站判断。');
  if(todo.length)fail('unsearched','仍有相关站点未深入核对，见 next。');
  const items=list(report.candidates).sort((a,b)=>Number(b.visualReview?.level==='original')-Number(a.visualReview?.level==='original'));
  for(const c of items){
    const v=c.visualReview,s=query.get(c.searchId),id=c.sourceId;
    if(!v||!s||s.status!=='ok'||s.sourceId!==id)continue;
    const img=list(c.evidence).find(e=>e.kind==='image'&&e.id===v.imageId);
    if(!img||!text(img.location)||!text(v.designKey))continue;
    // Extra public works can explain a choice but never fill a catalog quota.
    if(snapshot&&!snapshot.sources.some(site=>site.id===id||host(site.url)===host(s.url))&&
       host(s.url)&&id===host(s.url)&&host(c.canonicalUrl)===id&&s.depth==='results'&&
       s.resultUrls?.includes(c.canonicalUrl)&&v.level==='original'&&host(img.location)){
      supplements.push({id:c.id,source:id,url:c.canonicalUrl});
      continue;
    }
    // A classified report cannot use an entry, an unrelated domain or a missing depth as an original.
    if(!allowed(id)||(roles.get(id)&&s.depth!=='results')||
       (s.depth&&snapshot&&host(s.url)!==host(sites.get(id)?.url))){
      if(c.decision==='recommend')fail('non-visual','入选图缺少有效图库出处 '+c.id);
      continue;
    }
    if(!['thumbnail','original'].includes(v.level))continue;
    const g=group(id),loc=img.location.split('#')[0],key=v.designKey.trim().toLowerCase();
    const chosen=decisions.get(c.id);
    if(images.has(loc)||seen.has(key)){
      images.add(loc);seen.add(key);
      if(chosen)fail('duplicate-source','重复图片或同款设计进入交付 '+c.id);
      continue;
    }
    images.add(loc);seen.add(key);g.images++;
    if(v.level!=='original')continue;
    originals.add(key);g.originals++;g[s.round==='initial'?'initial':'challenge']++;
    const a=c.assessments,passed=[];
    if(!a||!['functional','aesthetic'].every(t=>['pass','reject'].includes(a[t]?.result)&&text(a[t]?.reason))||
        a.functional.reason.trim()===a.aesthetic.reason.trim()){
      missing.push(c.id);continue;
    }
    const eligible=['recommend','alternative'].includes(c.decision)&&list(c.checks).length>0&&list(c.checks).every(t=>t.status==='pass');
    for(const track of Object.keys(tracks)){
      if(eligible&&a[track].result==='pass'){tracks[track].push(c.id);passed.push(track)}
    }
    if(eligible&&!passed.length)fail('no-track','合格项需独立通过至少一项筛选 '+c.id);
    if(passed.length)g.qualified++;
    if(chosen){
      if(!passed.includes(chosen.track)||!text(chosen.region))fail('track-mismatch','入选用途或借鉴区域与评审不符 '+c.id);
      else {selected[chosen.track].push(c.id);g.selected++}
    }
  }
  if(missing.length)fail('separate-review','原图缺独立的功能及审美判断 '+missing.slice(0,10).join('、')+'，共 '+missing.length+' 项');
  const stats=[...registry.values()].map(g=>({...g,ids:[...g.ids]}));
  const sum=k=>stats.reduce((n,g)=>n+g[k],0);
  const counts={searched:stats.filter(g=>g.deep).length,libraries:stats.filter(g=>g.originals).length,
    images:sum('images'),designs:originals.size,qualified:sum('qualified')};
  const titles={searched:'深入查询的不同站点',libraries:'有原图的不同图库',images:'去重初看',designs:'放大核图',qualified:'重点备选含入选'};
  for(const k of Object.keys(counts))fmt(counts[k],k==='designs'?Math.max(50,Number(report.scope?.visualPool?.target)||0):targets[k],titles[k]);
  for(const track of Object.keys(tracks)){
    if(!selected[track].length||!tracks[track].some(id=>!decisions.has(id)))
      fail('compare-track',(track==='functional'?'功能':'审美')+'需有亲自核对的入选图及未入选备选，指明借鉴区域和取舍。');
  }
  const added=stats.filter(g=>g.challenge&&!g.initial);
  if(!sum('initial')||!added.length)fail('new-gallery','初查与补查之间须新增真实图库的非重复原图，不能只换分类或重试。');
  const dominant=stats.filter(g=>g.images>counts.images*targets.maxShare||g.originals>counts.designs*targets.maxShare||g.qualified>counts.qualified*targets.maxShare);
  for(const g of dominant){
    if(!added.some(o=>o.site!==g.site)||!text(report.challenge?.concentration?.[g.site]))
      fail('concentration',g.site+' 超过 40%，换图库补查并在 challenge.concentration 记录对比结论。');
  }
  const canStop=problems.every(p=>['unsearched','search-depth','new-gallery','compare-track','concentration'].includes(p.code));
  const exhausted=canStop&&['access-limited','budget-reached'].includes(report.scope?.stopReason)&&
    !!report.scope?.gaps?.length&&text(report.scope?.limitEvidence)&&
    list(report.searches).some(s=>s.round==='challenge'&&(s.status==='blocked'||s.depth==='results'));
  for(const id of unclassified)todo.push({id,action:'按任务判断来源类型，核心图库优先'});
  const next=todo.sort((a,b)=>Number(b.role==='core')-Number(a.role==='core'));
  if(problems.length) {
    // Unvisited sites first. If those ran out, suggest a separate, non-dominant pool.
    if(!next.length && !exhausted && problems.some(p=>['search-depth','new-gallery','concentration'].includes(p.code))){
      for(const r of rows){
        const site=sites.get(r.id);
        if(allowed(r.id)&&site&&r.status!=='access-limited'&&!dominant.some(g=>g.ids.includes(r.id))
           &&!stats.some(g=>g.ids.includes(r.id)&&g.originals)){
          next.push({id:r.id,url:site.url,action:'查原站其他同题作品，放大验证，并与两路备选比较'});
        }
      }
      if(!next.length)next.push({action:'重新筛选未纳入的相邻图库，换站查相同任务或风格，记录原图或访问限制'});
    }
    for(const issue of problems)next.push({action:issue.message});
  }
  return {status:!problems.length?'ready':exhausted?'limited':'retry',counts,stats,tracks,selected,supplements,
    dominant:dominant.map(g=>g.site),newLibraries:added.map(g=>g.site),next,problems};
}
if(require.main===module){
  const [file,platform,record]=process.argv.slice(2);
  if(!file||!platform||platform==='--check'&&!record)throw Error('用法 node scripts/review-sources.cjs 来源快照.json ios 或 来源快照.json --check 记录.json');
  const snapshot=JSON.parse(fs.readFileSync(file,'utf8'));
  const review=platform==='--check';
  const result=review?reviewSources(JSON.parse(fs.readFileSync(record,'utf8')),snapshot):plan(snapshot,platform);
  console.log(JSON.stringify(result,null,2));
  if(review&&result.status!=='ready')process.exitCode=result.status==='retry'?2:1;
}
module.exports={reviewSources,plan,targets};
