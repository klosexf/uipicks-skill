'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../skills/uipicks-reference');
const json=fs.readFileSync(path.join(root,'references/materials.json'),'utf8').trim();
const template=fs.readFileSync(path.join(__dirname,'materials.template.html'),'utf8');
const file=path.join(root,'assets/materials.html');
const html=template.replace('__DATA__',()=>json.replaceAll('<','\\u003c'));
if(process.argv.includes('--check')) {
 if(fs.readFileSync(file,'utf8')!==html) throw Error('请先执行 node work/ai-navigation/material-gallery.cjs 更新样本册');
} else fs.writeFileSync(file,html);
