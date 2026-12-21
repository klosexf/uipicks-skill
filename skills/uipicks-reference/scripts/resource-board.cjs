'use strict';
// Offline only. A review record describes what the researcher actually inspected.
// Opening the URLs and checking the visual meaning still require a human or agent.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const {eligible}=require('./search-sources.cjs');
function check(ok,message){if(!ok)throw Error(message)}
function text(x,key){
  check(typeof x==='string'&&x.trim()&&x.length<=1800,'缺少或过长的 '+key);
  return x.trim();
}
function url(x){
  const u=new URL(text(x,'url'));
  check(u.protocol==='https:'&&!u.username&&!u.password,'需要公开 HTTPS 链接');
  return u.href;
}
function read(root,name,max=8*1024*1024){
  check(!path.isAbsolute(text(name,'file')),'只接受相对路径');
  const file=fs.realpathSync(path.resolve(root,name)),info=fs.statSync(file);
  check(file.startsWith(root+path.sep)&&info.isFile()&&info.size>0&&info.size<=max,'越界、空文件或文件太大 '+name);
  return fs.readFileSync(file);
}
function hash(buf){return crypto.createHash('sha256').update(buf).digest('hex')}
function asset(root,ref,used,license=false){
  const b=read(root,ref.file,license?131072:1048576);
  check(hash(b)===ref.sha256,'文件已变化 '+ref.file);
  const href=url(ref.url);
  if(license)return {url:href,name:text(ref.name,'许可名称'),body:b.toString('utf8')};
  check(!used.has(ref.sha256),'不同资源不可共用同一张预览图');
  used.add(ref.sha256);
  const name=path.basename(ref.file),svg=/\.svg$/i.test(name);
  if(svg){
    const xml=b.toString('utf8').replace(/<!--[\s\S]*?-->/g,'').trim();
    check(/^<svg\s/i.test(xml)&&/<\/svg>$/i.test(xml)&&/<(?:path|circle|rect|ellipse|polygon|polyline|line)\s/i.test(xml)
      &&!/<(?!\/?(?:svg|g|title|desc|path|circle|rect|ellipse|polygon|polyline|line)\b)|\bon\w+\s*=|href|\bstyle\s*=|url\s*\(|<!|&|\\/i.test(xml),'仅接受无外部引用的静态几何 SVG');
  }else check(/\.png$/i.test(name)&&b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')),'预览需为 PNG 或静态 SVG');
  return {name,svg,src:'data:image/'+(svg?'svg+xml':'png')+';base64,'+b.toString('base64'),href};
}
function distinct(list,label){
  check(Array.isArray(list)&&list.length&&list.length<=100,label+' 需要 1–100 项');
  const clean=list.map(v=>text(v,label));
  check(new Set(clean).size===clean.length,label+' 不得重复');return clean;
}
function init(plan,needs){
  check(plan.status==='unverified'&&plan.leads?.length,'没有可核对的线索');
  return {title:'',query:plan.query,needs:distinct(needs,'需求'),scope:'',date:'',profiles:'profiles.json',
    sites:plan.leads.map(s=>({id:s.id,why:'',limit:'',access:'',routes:s.routes,
      items:needs.map(need=>({need,status:'unknown',evidence:'',url:''}))}))};
}
function load(file){
  const root=fs.realpathSync(path.dirname(file)),cfg=JSON.parse(fs.readFileSync(file,'utf8'));
  const title=text(cfg.title,'标题'),query=text(cfg.query,'原需求'),scope=text(cfg.scope,'检索范围');
  const date=text(cfg.date,'核对日期'),needs=distinct(cfg.needs,'需求');
  check(/^\d{4}-\d\d-\d\d$/.test(date)&&new Date(date).toISOString().slice(0,10)===date,'日期无效');
  const directory=cfg.profiles?JSON.parse(read(root,cfg.profiles)).sources:[];
  const records=cfg.records?JSON.parse(read(root,cfg.records)):[];
  check(Array.isArray(records),'原始文件记录格式错误');
  const ids=new Set(),hosts=new Set(),used=new Set(),sites=[],excluded=[];
  let size=0;
  check(Array.isArray(cfg.sites)&&cfg.sites.length,'未提供网站');
  for(const row of cfg.sites){
    const id=text(row.id,'站点 ID'),source=directory.find(s=>s.id===id);
    check(/^[a-z0-9][a-z0-9_-]*$/i.test(id)&&!ids.has(id),'重复或异常站点 ID');ids.add(id);
    check(source?!row.external:row.external===true,'站点不在目录，站外补充需单列 '+id);
    const name=text(source?.name||row.name,'站名'),home=url(source?.url||row.url);
    if(row.exclude){excluded.push({name,reason:text(row.exclude,'排除理由')});continue}
    check(!source||eligible(source),'未核实匿名入口 '+name);
    check(!hosts.has(home),'重复网站');hosts.add(home);
    const why=text(row.why,'推荐理由'),limit=text(row.limit,'取舍'),access=text(row.access,'获取条件');
    const license=row.license?asset(root,row.license,null,true):null;
    check(row.items?.length===needs.length,'请逐项记录，缺少时标明未找到或待核实');
    const evidenceUrls=new Set();
    const items=needs.map(need=>{
      const x=row.items.find(t=>t.need===need);
      check(x&&['verified','alternative','missing','unknown'].includes(x.status),'缺失或无效的核对项 '+need);
      const evidence=text(x.evidence,'核对说明'),verified=x.status==='verified'||x.status==='alternative';
      check(verified||(!x.file&&!x.sha256),'缺项不能配图');
      const href=verified||x.url?url(x.url):null;
      if(verified&&href===home)text(x.homeReason,'首页就是操作入口的理由');
      if(verified){
        const u=new URL(href);
        u.hash='';
        const file=/\.(svg|png|webp|jpe?g|pdf|zip|woff2?)$/i.test(u.pathname);
        if(file)u.search='';
        else u.searchParams.sort();
        const entry=u.href;
        check(!evidenceUrls.has(entry)||(!file&&text(x.sharedReason,'共用入口时须逐项说明可定位的独立内容')),'不同需求不能重复使用同一份资源 '+name+' · '+need);
        evidenceUrls.add(entry);
      }
      if(x.file){
        const matched=records.filter(r=>r.site===id&&r.need===need);
        check(matched.length===1&&matched[0].file===x.file&&matched[0].sha256===x.sha256&&url(matched[0].url)===href,
          '预览与来源记录不匹配 '+name+' · '+need);
        if(/\.svg$/i.test(x.file))check(/\.svg$/i.test(new URL(href).pathname),'请绑定 SVG 文件的原始链接');
      }
      const preview=x.file?asset(root,x,used):null;
      if(preview){
        check(license||!preview.svg,'内嵌 SVG 需要相应许可原文及来源');
        size+=preview.src.length;check(size<16*1024*1024,'请精简内嵌预览，或改为原站链接');
      }
      // Require original files for file-based downloads. A document link is still a legitimate resource.
      const status=x.status==='verified'&&cfg.requireFiles===true&&!preview?'unknown':x.status;
      const difference=status==='alternative'?text(x.difference,'替代项与原需求的差异'):'';
      return {need,evidence,status,href,preview,difference};
    });
    const count=items.filter(x=>x.status==='verified').length;
    const full=count===needs.length,unknown=items.filter(x=>x.status==='unknown').length;
    const note=row.note?text(row.note,'简短差异'):'';
    const alternatives=items.filter(x=>x.status==='alternative').length;
    const site={id,name,home,why,limit,access,items,count,unknown,alternatives,full,license,note,external:!source};
    if(row.bundle===true||row.bundle==='with-alternatives'){
      const alternate=row.bundle==='with-alternatives'&&alternatives>0&&count+alternatives===needs.length;
      check((full||alternate)&&license&&items.every(x=>x.preview?.svg),'仅完整核实且有许可的 SVG 可以成套导出');
      const sources=[name,date,license.url,...items.map(x=>[x.need,x.preview.name,x.href,x.difference&&'替代项 · '+x.difference].filter(Boolean).join('  '))].join('\n');
      const files=items.map(x=>[x.preview.name,Buffer.from(x.preview.src.split(',')[1],'base64')]);
      site.zip=assetPack([...files,['LICENSE.txt',license.body],['SOURCES.txt',sources]]).toString('base64');
    }
    sites.push(site);
  }
  check(sites.length,'没有可以展示的网站，请说明实际检索缺口');
  sites.sort((a,b)=>b.count-a.count||a.unknown-b.unknown);
  return {title,query,date,scope,needs,sites,excluded,night:cfg.night===true};
}
function render(data){
  return fs.readFileSync(path.join(__dirname,'../assets/resource-board.html'),'utf8')
    .replace('/*UIPICKS_RESOURCES*/null',()=>JSON.stringify(data).replace(/</g,'\\u003c'));
}
function main([cmd,file,out,...needs]){
  check(file&&['init','check','build'].includes(cmd),'用法 init 线索.json 核对.json 需求1 需求2… | check 核对.json | build 核对.json 结果.html');
  if(cmd==='init'){
    check(out&&out.endsWith('.json'),'需要一个新 JSON 路径');
    fs.writeFileSync(out,JSON.stringify(init(JSON.parse(fs.readFileSync(file)),needs),null,2),{flag:'wx'});return;
  }
  const data=load(file);
  if(cmd==='build'){
    check(out&&out.endsWith('.html'),'需要一个新 HTML 路径');
    fs.writeFileSync(out,render(data),{flag:'wx'});
  }
  console.log(JSON.stringify({full:data.sites.filter(s=>s.full).map(s=>s.name),compared:data.sites.length,excluded:data.excluded.length}));
}
module.exports={init,load,render};
if(require.main===module)try{main(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=1}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit=0; bit<8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function assetPack(entries) {
  const local = [], central = [], seen = new Set();
  let offset = 0;
  for (const [name, content] of entries) {
    if (!/^[a-z0-9][a-z0-9_.-]*$/i.test(name) || seen.has(name)) throw new Error('Invalid resource path: ' + name);
    seen.add(name);
    const filename = Buffer.from(name, 'utf8'), data = Buffer.from(content), crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x800, 6);
    header.writeUInt16LE(33, 12); // 1980-01-01; reproducible rather than a misleading build date.
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(filename.length, 26);
    local.push(header, filename, data);
    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50, 0); record.writeUInt16LE(20, 4); record.writeUInt16LE(20, 6); record.writeUInt16LE(0x800, 8); record.writeUInt16LE(33, 14);
    record.writeUInt32LE(crc, 16); record.writeUInt32LE(data.length, 20); record.writeUInt32LE(data.length, 24); record.writeUInt16LE(filename.length, 28); record.writeUInt32LE(offset, 42);
    central.push(record, filename);
    offset += header.length + filename.length + data.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(seen.size, 8); end.writeUInt16LE(seen.size, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}
