'use strict';
// Local provenance and matching checks. No network, image judgement or reviewer impersonation.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const str=s=>typeof s==='string'&&s.trim().length>0;
const need=(ok,msg)=>{if(!ok)throw Error('混排盲评 · '+msg)};
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
function bytes(root,f){
  need(str(f)&&!path.isAbsolute(f),'缺任务内相对路径');
  const p=fs.realpathSync(path.resolve(root,f));
  need(p.startsWith(root+path.sep)&&fs.statSync(p).isFile(),'文件越界');
  return fs.readFileSync(p);
}
function day(s){
  need(/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s,'日期须真实有效');
  return s;
}
function today(){
  const d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
function cutoff(now){
  const d=new Date(day(now)),month=d.getUTCMonth();d.setUTCFullYear(d.getUTCFullYear()-1);
  if(d.getUTCMonth()!==month)d.setUTCDate(0);
  return d.toISOString().slice(0,10);
}
function verify(pool,root){
  const now=today(),min=cutoff(now),seen=new Set(),products=new Set(),scenes=new Set();
  need(str(pool.scene)&&str(pool.platform)&&str(pool.criteria)&&Array.isArray(pool.items),'缺任务、平台、盲评标准或样本');
  need(day(pool.date)<=now&&pool.date>=min,'本轮日期不在有效期');
  for(const r of pool.items){
    need(['candidate','benchmark','component'].includes(r.role)&&str(r.state),'标明用途和实际状态');
    // Old candidates in a mixed round stay frozen when only their siblings are revised.
    // The actual frame under consideration must also match the live PNG in checkModern.
    const copy='blind-history/'+r.sha256+'.png';
    const b=bytes(root,r.role==='candidate'&&/^[0-9a-f]{64}$/.test(r.sha256)&&fs.existsSync(path.join(root,copy))?copy:r.file);
    const sig=b.toString('hex',0,8);
    need(sig==='89504e470d0a1a0a'||sig.startsWith('ffd8ff')||b.toString('ascii',8,12)==='WEBP','需要完整图片');
    need(hash(b)===r.sha256&&!seen.has(r.sha256),'重复或已换图 '+r.file);seen.add(r.sha256);
    if(r.role==='candidate'){scenes.add(r.file);continue}
    const u=new URL(r.source);need(/^https?:$/.test(u.protocol)&&!u.username&&!u.password&&str(r.product)&&str(r.basis),'缺实图来源或时间依据');
    if(r.date)need(day(r.date)<=pool.date,'未来的参考图日期');
    if(r.role==='component'){
      need(str(r.region)&&str(r.adapt)&&str(r.limit),'局部参考须写明位置、转用和限制');
      continue;
    }
    need(r.platform===pool.platform&&r.scene===pool.scene&&str(r.match)&&str(r.gap)&&str(r.quality),'对标产品须同平台同任务，注明适用关系、质量依据与状态差异');
    need(day(r.date)>=min&&['capture','release','firsthand'].includes(r.dateType),'整屏需近一年实图，访问时间无效。老图或时间不明可作为 component');
    const doc=bytes(root,r.proof);
    need(hash(doc)===r.proofSha256&&str(r.dateAnchor)&&str(r.imageAnchor)&&r.dateAnchor!==r.imageAnchor&&
      doc.includes(r.dateAnchor)&&doc.includes(r.imageAnchor),'来源记录须同时定位有据日期和对应图');
    need(r.dateAnchor.includes(r.date),'日期锚点须包含 ISO 日期，其他格式用带原文的核实记录');
    products.add(r.product.normalize('NFKC').toLowerCase().replace(/\s/g,''));
  }
  need(products.size>=2&&scenes.size,'每轮至少两款不同的近一年同场景产品，并混入待验图');
}
function make(root,cfg){
  const pool=JSON.parse(bytes(root,cfg));
  for(const r of pool.items){
    r.sha256=hash(bytes(root,r.file));
    if(r.role==='benchmark')r.proofSha256=hash(bytes(root,r.proof));
  }
  verify(pool,root);
  const rows=pool.items.filter(r=>r.role!=='component');
  for(let i=rows.length-1;i>0;i--){let j=crypto.randomInt(i+1);[rows[i],rows[j]]=[rows[j],rows[i]]}
  const order=rows.map(r=>({id:crypto.randomBytes(4).toString('hex'),sha256:r.sha256}));
  return {pool,order};
}
function keyFor(deck){
  return hash(JSON.stringify(deck))
}
function submit(deck,ballot,root){
  const {pool,order}=deck;verify(pool,root);
  const all=pool.items.filter(r=>r.role!=='component'),ids=new Set(order.map(x=>x.id));
  need(order.length===all.length&&ids.size===order.length&&order.every(x=>/^[a-f0-9]{8}$/.test(x.id))&&all.every(r=>order.some(x=>x.sha256===r.sha256)),'混排缺图或编号重复');
  need(str(ballot.reviewer)&&ballot.deck===keyFor(deck)&&ballot.blind===true,'独立评审人须先看无标签混排并绑定本轮');
  need(Array.isArray(ballot.ranking)&&ballot.ranking.length===order.length,'逐图排序，不能只给新稿分');
  const observations=new Set();
  for(const v of ballot.ranking){
    need(ids.delete(v.id)&&Number.isFinite(v.score)&&v.score>=0&&v.score<=10&&typeof v.veto==='boolean','编号、评分或否决标记无效');
    need(['first','region','strength','gap','peer','contrast'].every(k=>str(v[k]))&&
      v.peer!==v.id&&order.some(x=>x.id===v.peer),'缺第一眼、位置、优点、差距或同组对照');
    const detail=[v.region,v.strength,v.gap,v.contrast].join('').replace(/\s+/g,'');
    need(!observations.has(detail),'不能复制整段依据');observations.add(detail);
  }
}
function inspect(review,base){
  const root=fs.realpathSync(base),cache=new Map(),out=new Map(),reasons=new Set();
  need(str(review.independent)&&review.independent.trim()!==review.reviewer.trim(),'须有独立评审');
  for(const f of review.frames){
    need(str(f.audit)&&str(f.auditSha256)&&str(f.region)&&str(f.strength)&&str(f.benchmark)&&str(f.delta),'缺逐屏对照或已封存的独立评审 '+f.file);
    const reason=[f.region,f.strength,f.delta,f.reason].join('').replace(/\s+/g,'');
    need(!reasons.has(reason),'自评须逐屏记录具体差异');reasons.add(reason);
    if(!cache.has(f.audit)){
      const b=bytes(root,f.audit),{deck,ballot}=JSON.parse(b);
      submit(deck,ballot,root);cache.set(f.audit,{deck,ballot,sha:hash(b)});
    }
    const {deck,ballot,sha}=cache.get(f.audit);
    need(sha===f.auditSha256&&ballot.reviewer===review.independent,'评审人或封存记录已变化');
    const mine=deck.pool.items.find(r=>r.role==='candidate'&&r.file===f.file&&r.sha256===f.sha256);
    const ref=deck.pool.items.find(r=>r.role==='benchmark'&&r.file===f.benchmark);
    need(mine&&ref,'评分须对应本次原图与同组有效实图');
    const code=deck.order.find(r=>r.sha256===mine.sha256).id;
    const rank=ballot.ranking.findIndex(r=>r.id===code),v=ballot.ranking[rank];
    need(v.score===f.independentScore&&!v.veto&&v.score>=9,'独立原分不符、否决或未达 9 分 '+f.file);
    out.set(f.file,{rank:rank+1,total:deck.order.length,code,ref,v});
  }
  return out;
}
module.exports={make,submit,inspect,cutoff,keyFor};
if(require.main===module)try{
  const [cmd,config,arg,dest]=process.argv.slice(2),root=fs.realpathSync(path.dirname(path.resolve(config)));
  const write=(p,d)=>fs.writeFileSync(p,JSON.stringify(d,null,2),{flag:'wx'});
  if(cmd==='prepare'){
    need(/^[\w-]+$/.test(arg),'轮次请使用新英文或数字编号');
    const deck=make(root,path.basename(config)),dir=path.join(root,arg);
    fs.mkdirSync(dir);
    const history=path.join(root,'blind-history');
    fs.mkdirSync(history,{recursive:true});need(fs.realpathSync(history)===history,'历史目录不可为符号链接');
    for(const r of deck.pool.items.filter(x=>x.role==='candidate')){
      const file=path.join(history,r.sha256+'.png');
      if(!fs.existsSync(file))fs.writeFileSync(file,bytes(root,r.file),{flag:'wx'});
      need(hash(bytes(root,path.relative(root,file)))===r.sha256,'封存原图摘要不一致');
    }
    write(dir+'.key.json',deck);
    const blank={deck:keyFor(deck),reviewer:'',blind:false,ranking:[]};
    for(const {id,sha256} of deck.order){
      const r=deck.pool.items.find(s=>s.sha256===sha256);
      const b=bytes(root,r.file),type=b[0]===137?'png':b[0]===255?'jpeg':'webp';
      fs.writeFileSync(path.join(dir,id+'.html'),'<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#eee}img{display:block;width:100%;height:100vh;object-fit:contain}</style><img alt="" src="data:image/'+type+';base64,'+b.toString('base64')+'">',{flag:'wx'});
      blank.ranking.push({id,score:null,veto:null,first:'',region:'',strength:'',gap:'',peer:'',contrast:''});
    }
    write(path.join(dir,'ballot.json'),blank);console.log('仅向独立评审展示等尺寸画面、空白评分单与任务标准。');
  }else if(cmd==='seal'){
    const deck=read(config),ballot=read(arg);submit(deck,ballot,root);
    write(dest,{deck,ballot});console.log('已封存，保留所有原分。',hash(fs.readFileSync(dest)));
  }else throw Error('prepare TASK/pool.json round1 或 seal TASK/round1.key.json 评分单.json TASK/result.json');
}catch(e){console.error(e.message);process.exitCode=1}
