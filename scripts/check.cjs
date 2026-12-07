'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');let count=0;
for(const folder of ['app','server','scripts','tests'])for(const name of fs.readdirSync(path.join(root,folder))){
  if(!/\.(js|cjs)$/.test(name))continue;
  const result=spawnSync(process.execPath,['--check',path.join(root,folder,name)],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);count++;
}
for(const page of ['index.html','panel.html']){
  const html=fs.readFileSync(path.join(root,'app',page),'utf8');
  for(const match of html.matchAll(/(?:src|href)="\/([^"?#]+)"/g))assert.ok(fs.existsSync(path.join(root,'app',match[1])),page+': missing '+match[1]);
}
const manifest=JSON.parse(fs.readFileSync(path.join(root,'app/manifest.webmanifest'),'utf8'));
for(const icon of manifest.icons){const file=fs.readFileSync(path.join(root,'app',icon.src.slice(1)));assert.equal(file.subarray(1,4).toString(),'PNG');const size=Number(icon.sizes.split('x')[0]);assert.equal(file.readUInt32BE(16),size);assert.equal(file.readUInt32BE(20),size);}
const preserved=JSON.parse(fs.readFileSync(path.join(root,'docs/domain-sha256.json'),'utf8'));
for(const [name,hash]of Object.entries(preserved))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'app',name))).digest('hex'),hash,'Unreviewed financial-engine change: '+name);
console.log(`Syntax checked ${count} files; HTML references, PWA icons and ${Object.keys(preserved).length} preserved domain modules verified.`);
