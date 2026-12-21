'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {researchPlan,rankedSources,discover}=require('../skills/uipicks-reference/scripts/search-sources.cjs');
const {load,init,render}=require('../skills/uipicks-reference/scripts/resource-board.cjs');
const route={url:'https://example.org/all',purpose:'图标',verified:true,anonymous:true,free:true,scopes:[{materials:['icons'],outputs:['svg'],platforms:['web']}]};
const data={labels:{materials:{icons:'图标'},platforms:{ios:'iOS'},outputs:{svg:'SVG'}},sources:[
 {name:'Demo',id:'a',url:'https://example.org/',materials:['icons'],routes:[route,{...route,anonymous:false,url:'https://example.org/member'}]}]};
const opts={query:'演示 App 找一组 SVG 图标，月亮、行星'};
test('filter-only queries retain the precise public routes',()=>{
 const a=rankedSources(data,{material:'icons',output:'svg'});
 assert.deepEqual(a[0].matchingRoutes,[route]);
});
test('portable asset plan does not assume mobile platform or invent a hit',()=>{
 assert.equal(discover(data,opts).hits.length,0);
 const plan=researchPlan(data,opts);
 assert.equal(plan.status,'unverified');assert.equal(plan.leads[0].routes[0].url,route.url);
 assert.equal(plan.leads[0].routes.length,1);
 assert.equal(researchPlan(data,{...opts,platform:'ios'}).total,0);
 assert.equal(researchPlan(data,{...opts,site:'other'}).total,0);
 assert.equal(init(plan,['月亮']).sites[0].items[0].status,'unknown');
});
function sample(edit){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'resource-test-'));
 try{
  const file='moon.svg',url='https://example.org/moon.svg',need='月亮';
  const bytes='<svg xmlns="http://www.w3.org/2000/svg"><circle cx="5" cy="5" r="3"/></svg>';
  function write(name,body){fs.writeFileSync(path.join(dir,name),body);return crypto.createHash('sha256').update(body).digest('hex')}
  const img={file,sha256:write(file,bytes),url,need};
  const license={file:'notice.txt',sha256:write('notice.txt','example terms'),name:'示例',url:'https://example.org/terms'};
  const item={...img,status:'verified',evidence:'实际入口'};
  const row={id:'a',access:'匿名读取',why:'核对文件',limit:'测试示例',items:[item],license,bundle:true};
  const c={needs:[need],profiles:'p.json',records:'files.json',query:'查找',title:'示例',scope:'本地',date:'2026-12-18',sites:[row]};
  const records=[{...img,site:'a'}];edit?.(c,row,item,records,write);
  write('files.json',JSON.stringify(records));write('p.json',JSON.stringify(data));write('input.json',JSON.stringify(c));
  return load(path.join(dir,'input.json'));
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
test('verified complete set exports with original files and attribution',()=>{
 const s=sample().sites[0],zip=Buffer.from(s.zip,'base64');
 assert(s.full);assert(zip.includes('moon.svg')&&zip.includes('LICENSE.txt')&&zip.includes('SOURCES.txt'));
});
test('no attached images required for document links or incomplete alternatives',()=>{
 const r=sample((c,s,x)=>{delete x.file;delete x.sha256;s.bundle=false;c.sites.unshift({...s,id:'ext',name:'Other',url:'https://other.org',external:true,items:[{need:'月亮',status:'unknown',evidence:'未实测'}]})});
 assert.deepEqual(r.sites.map(s=>s.full),[true,false]);assert.equal(r.sites[1].items[0].preview,null);
});
test('embedded text is inert',()=>assert(!render(sample(c=>c.title='</script><x>$&')).includes('</script><x>')));
for(const [name,fn,re] of [
 ['swapped URL',(c,s,x)=>x.url='https://example.org/sun.svg',/不匹配/],
 ['other site record',(c,s,x,r)=>r[0].site='b',/不匹配/],
 ['wrong file',(c,s,x,r,write)=>write(x.file,'bad'),/已变化/],
 ['unverified preview',(c,s,x)=>x.status='missing',/缺项/],
 ['active URI',(c,s,x)=>x.url='javascript:bad',/HTTPS/],
 ['missing license',(c,s)=>delete s.license,/许可/],
 ['duplicate site',c=>c.sites.push(c.sites[0]),/重复/],
 ['masquerading as indexed',(c,s)=>s.id='unknown',/目录/],
 ['unaccounted need',c=>c.needs.push('星星'),/逐项/],
 ['active SVG',(c,s,x,r,write)=>{r[0].sha256=x.sha256=write(x.file,'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><path d="M0 0"/></svg>')},/静态/]
])test('refuse '+name,()=>assert.throws(()=>sample(fn),re));
