'use strict';
// Geometry is supplied by the designer (from the rendered UI or ruler). No gaze inference.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const text=x=>typeof x==='string' && x.trim().length>0;
const list=a=>Array.isArray(a)&&a.length>0&&a.every(text);
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu,'');
const key=a=>JSON.stringify(a.map(norm));
const unique=a=>new Set(a).size===a.length;
const layouts=['叠放','纵列','分栏','网格','顺序轴','矩阵','画布','翻页','其他'];
const need=(v,msg)=>{if(!v)throw Error(msg)};
const digest=b=>createHash('sha256').update(b).digest('hex');
const json=f=>JSON.parse(fs.readFileSync(f,'utf8'));
function sizeOf(png){
  need(png.length>=33&&png.toString('hex',0,8)==='89504e470d0a1a0a'&&png.toString('ascii',12,16)==='IHDR','须用实际 PNG');
  return [png.readUInt32BE(16),png.readUInt32BE(20)];
}
function bounds(rect,[w,h],label){
  need(Array.isArray(rect)&&rect.length===4&&rect.every(Number.isFinite),label+' 填 [x,y,宽,高]');
  const [x,y,a,b]=rect;
  need(x>=0&&y>=0&&a>0&&b>0&&x+a<=w+.5&&y+b<=h+.5,label+' 不在原画板内，按逻辑尺寸测量首屏可见部分');
  return [x/w,y/h,a/w,b/h];
}
function row(id,obj,size){
  need(obj&&list(obj.read)&&obj.read.length>=2&&unique(obj.read.slice(0,2).map(norm)),id+' 写第一眼与第二眼的不同信息');
  need(list(obj.path)&&text(obj.feedback),id+' 写首个任务操作、后续动作和结果反馈');
  need(layouts.includes(obj.layout),id+' 写清主要区域的排布方式，候选为 '+layouts.join('、'));
  if(obj.parts!==undefined){
    need(Array.isArray(obj.parts),id+' 重复内容须用矩形数组标注');
    obj.parts.forEach(rect=>bounds(rect,size,id+' 子项'));
  }
  return {id,layout:obj.layout,read:key(obj.read.slice(0,2)),path:key(obj.path),
    body:bounds(obj.body,size,id+' 主体'),entry:bounds(obj.entry,size,id+' 首次操作')};
}
function intersection([x,y,w,h],[a,b,c,d]){
  const i=Math.max(0,Math.min(x+w,a+c)-Math.max(x,a))*Math.max(0,Math.min(y+h,b+d)-Math.max(y,b));
  return i/(w*h+c*d-i);
}
function distance([x,y,w,h],[a,b,c,d]){
  return Math.hypot(x+w/2-a-c/2,y+h/2-b-d/2);
}
function compare(rows,phase){
  const issues=[],pairs=[];
  for(const [i,a] of rows.entries())for(const b of rows.slice(i+1)){
    const tag=phase+' '+a.id+' / '+b.id+' ';
    const different=[];
    if(a.layout!==b.layout)different.push('组织方式');
    if(intersection(a.body,b.body)<.65)different.push('主体范围');
    if(distance(a.entry,b.entry)>=.15)different.push('操作位置');
    if(a.read===b.read&&a.path===b.path)issues.push(tag+'前两眼与操作路径重复，回到使用情境');
    if(different.length<2)issues.push(tag+'构图过近，仅改变'+(different.join('、')||'文字或装饰')+'，回到草图');
    pairs.push({ids:[a.id,b.id],different});
  }
  need(!issues.length,issues.join('。'));
  return pairs;
}
function plan(options,variants,functions,dims){
  need(list(functions)&&unique(functions),'须锁定共用功能清单 functions');
  const winners=options.filter(o=>o.variant);
  need(winners.length===3&&variants.every(id=>winners.some(o=>o.variant===id)),'三稿需各选一张不同草图');
  const rows=variants.map(id=>{
    const o=winners.find(x=>x.variant===id),r=o.route;
    need(text(r?.scene)&&text(r?.cost),id+' 缺 route 的使用场景或取舍');
    const size=dims.get(id);
    need(size&&size.length===2,id+' 缺原稿尺寸');
    return {...row(id,r,size),scene:norm(r.scene),size,option:o};
  });
  need(unique(rows.map(v=>v.scene)),'三稿使用情境重复，先分清进入页面时的任务状态');
  compare(rows,'选稿');
  return {rows,functions};
}
// All three modes share a contract. Fresh already verifies files and selections in fresh.cjs.
function loadPlan(record,base,boards){
  const loc=f=>path.resolve(base,f);
  const fresh=record.mode==='fresh'?json(loc(record.fresh)):null;
  const src=fresh||record;
  need(text(src.options),'三稿缺 options。先画六张草图并按使用情境选三');
  const opts=json(loc(src.options)),dims=new Map(),hashes=[digest(fs.readFileSync(loc(src.options)))];
  need(Array.isArray(opts)&&opts.length>=6&&unique(opts.map(o=>o.id)),'至少六张独立草图');
  for(const o of opts){
    need([o.id,o.image,o.focus,o.structure,o.action,o.reason].every(text),'每张草图要有重心、结构、动作与取舍');
    const bytes=fs.readFileSync(loc(o.image)),[w,h]=sizeOf(bytes);
    hashes.push(digest(bytes));
    need(boards.artboards.some(b=>(!o.variant||o.variant===b.variant)&&b.target.width===w&&b.target.height===h),o.id+' 草图尺寸与目标不符');
    if(o.variant)dims.set(o.variant,[w,h]);
  }
  need(unique(hashes.slice(1)),'草图重复，须重新排布');
  const p=plan(opts,record.variants,fresh?json(loc(fresh.brief)).functions:record.functions,dims);
  if(!fresh){
    const refs=record.references||[];
    for(const v of p.rows){
      const o=v.option;
      for(const k of ['functional','aesthetic']){
        const ref=o[k];
        need(text(ref?.id)&&text(ref.change)&&refs.some(r=>r.candidateId===ref.id),v.id+' 需关联获准实图及影响 '+k);
        if(record.mode==='open'){
          const picks=json(loc(record.research)).recommendations;
          need(picks.some(x=>x.candidateId===ref.id&&x.track===k),v.id+' 原图与筛选用途不符 '+k);
        }
      }
      if(record.mode==='open')need(json(loc(record.material)).variants.some(x=>x.id===v.id&&x.ref===o.aesthetic.id),v.id+' 选稿与质感计划未对齐');
    }
  }
  return {...p,hashes};
}
function delivery(p,delivery){
  const rows=p.rows.map(a=>{
    const r=delivery.screens.find(s=>s.id===a.id)?.observed;
    const actual=row(a.id,r,a.size);
    need(actual.read===a.read&&actual.path===a.path&&actual.layout===a.layout,a.id+' 实际阅读、路径或结构偏离选稿，按实物复评');
    need(p.functions.every(k=>Object.hasOwn(r.access||{},k)&&text(r.access[k])),a.id+' 有功能缺少实际入口 '+p.functions.filter(k=>!text(r.access?.[k])).join('、'));
    return actual;
  });
  const result=compare(rows,'成稿');
  need(Array.isArray(delivery.pairs)&&delivery.pairs.length===3,'须逐对复看三个组合');
  for(const {ids} of result){
    const pair=delivery.pairs.find(p=>list(p.ids)&&p.ids.length===2&&ids.every(id=>p.ids.includes(id)));
    need(pair?.verdict==='不同'&&text(pair.silhouette)&&text(pair.tradeoff),ids.join(' / ')+' 缺遮挡复看、取舍或仍然同构');
  }
  need(unique(delivery.pairs.map(x=>norm(x.silhouette))),'逐对写出可见差异，不能重复同一句评语');
  return result;
}
module.exports={plan,loadPlan,delivery,compare,row,layouts};


// Offline comparison uses the supplied boxes, then exposes the actual pixels for verification.
function sheet(record,base,plans,final){
  const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const cols=plans.rows.map(({id,size,option})=>{
    const s=record.delivery?.screens?.find(x=>x.id===id);
    const r=final?s?.observed:option.route;
    row(id,r,size);
    const bytes=fs.readFileSync(path.resolve(base,final?s.screen:option.image));
    const [w,h]=sizeOf(bytes);
    need(Math.abs(w/size[0]-h/size[1])<.01,id+' 截图比例错误');
    const rect=(k,box=r[k])=>{const [x,y,a,b]=box;return `<rect x="${x}" y="${y}" width="${a}" height="${b}" class="${k}"/>`};
    return `<section><div><img alt="待核画面" src="data:image/png;base64,${bytes.toString('base64')}"><svg viewBox="0 0 ${size.join(' ')}">${rect('body')}${(r.parts||[]).map(box=>rect('part',box)).join('')}${rect('entry')}</svg></div><p><strong>${esc(id)}　${esc(option.route.scene)}</strong><br>${esc(r.read.join(' → '))}<br>${esc(r.path.join(' → '))}　${esc(r.feedback)}</p></section>`;
  });
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>UIPicks · 三稿复看</title>
  <style>*{box-sizing:border-box}body{background:#efefeb;color:#232b27;margin:3vw auto;padding:0 3vw;max-width:1460px;font:16px/1.6 system-ui,sans-serif}h1{font-size:24px}main{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2vw;margin:24px 0}section>div{position:relative;background:#fff}img,svg{display:block;width:100%}svg{position:absolute;inset:0;height:100%}.body{fill:#c2c5c3}.part{fill:#a2a8a4;stroke:white;stroke-width:3}.entry{fill:#222b26}label{display:inline-block;margin:3px 14px 4px 3px}input{accent-color:#232b27}section p{display:none}#mask:checked~main img{visibility:hidden}#mono:checked~main img{filter:grayscale(1) blur(4px)}#mono:checked~main svg,#image:checked~main svg{display:none}#overlay:checked~main .body{fill:#06589f22;stroke:#0871bf;stroke-width:3}#overlay:checked~main .part{fill:none;stroke:#0871bf;stroke-width:1}#overlay:checked~main .entry{fill:#f5bf19aa;stroke:#982a15;stroke-width:2}#info:checked~main p{display:block}small{color:#555} @media(max-width:680px){section p{font-size:12px}}</style>
  <h1>${final?'成稿':'草图'} · 三种构图复看</h1><input id="mask" type="radio" name="v" checked><label for="mask">主体与首个操作</label><input id="mono" type="radio" name="v"><label for="mono">灰度缩略</label><input id="image" type="radio" name="v"><label for="image">原图</label><input id="overlay" type="radio" name="v"><label for="overlay">核对位置</label><input type="checkbox" id="info"><label for="info">显示路径</label>
  <main>${cols.join('')}</main><small>灰色代表内容与分区，深色代表首个操作。位置来自本轮标注。切换到原图核实，再逐对判断用户会先看哪里、如何完成任务。</small></html>`;
}
if(require.main===module){
  try{
    const [cmd,name,target]=process.argv.slice(2);
    need(['plan','board'].includes(cmd)&&name,'用法 node scripts/three-layouts.cjs plan|board 评审.json [复看.html]');
    const r=json(name),base=path.dirname(path.resolve(name));
    need(r.variants?.length===3,'仅比较同一页面的三个不同构图');
    const p=loadPlan(r,base,json(path.resolve(base,r.baseline)));
    const final=cmd==='board';
    if(target){
      need(/\.html$/i.test(target),'指定新 HTML 文件');
      fs.writeFileSync(target,sheet(r,base,p,final),{flag:'wx'});
    }
    const rows=final?p.rows.map(v=>row(v.id,r.delivery.screens.find(s=>s.id===v.id)?.observed,v.size)):p.rows;
    console.log(JSON.stringify({status:'ready',pairs:compare(rows,final?'成稿':'选稿'),scope:'仅检查布局标注。逐对看图并运行完整交付验收。'},null,2));
  }catch(e){console.error(e.message);process.exitCode=1}
}
