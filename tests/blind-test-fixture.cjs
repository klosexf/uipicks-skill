'use strict';
const fs=require('node:fs'),path=require('node:path');
module.exports=function addBlindFixture(dir,m,write){
 const audit=path.basename(m.inventory[0])+'.audit.json';
 // Synthetic records for unit tests only. Exercise the actual blind-review verifier.
 const blind=require('../skills/uipicks-reference/scripts/blind-review.cjs');
 const date=new Date(Date.now()-86400000).toISOString().slice(0,10),scene='trail',platform='iOS';
 const benchmarks=['one','two'].map(product=>{
   const file=audit+product+'.png',proof=audit+product+'.txt';
   write(file,Buffer.concat([fs.readFileSync(path.join(dir,m.inventory[0])),Buffer.from(product)]));
   write(proof,date+' '+file);
   return {role:'benchmark',product,scene,platform,date,dateType:'capture',proof,dateAnchor:date,imageAnchor:file,
     file,state:scene,basis:'fixture',match:scene,quality:'fixture',gap:'fixture',source:'https://example.org/'+product};
 });

 write('pool.json',{date,scene,platform,criteria:'fixture',items:[...benchmarks,...m.inventory.map(file=>({role:'candidate',file,state:file}))]});
 const deck=blind.make(fs.realpathSync(dir),'pool.json'),ballot={deck:blind.keyFor(deck),blind:true,reviewer:'test fixture B',
   ranking:deck.order.map(({id},i)=>({id,score:9,veto:false,region:id,first:id,strength:id,gap:id,contrast:id,peer:deck.order[(i+1)%4].id}))};
 write(audit,{deck,ballot});
 m.independent=ballot.reviewer;
 const auditSha256=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(dir,audit))).digest('hex');
 for(const f of m.frames)Object.assign(f,{independentScore:9,audit,auditSha256,benchmark:audit+'one.png',region:f.file,strength:'fixture',delta:f.file});
};
