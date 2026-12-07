'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),ETA=require('./eta.cjs');
async function handle(action,input,state,folder,actor){
  if(!['admin','accountant'].includes(actor.role)||actor.role!=='admin'&&!['status','check'].includes(action)){const error=Error('هذه العملية غير متاحة لصلاحيتك');error.status=403;throw error;}
  const settings=state.enterprise.govSettings,keyFile=path.join(folder,'dev-eta-key.bin'),vaultFile=path.join(folder,'dev-eta-credentials.bin');let credentials={};
  const key=()=>{if(!fs.existsSync(keyFile))fs.writeFileSync(keyFile,crypto.randomBytes(32),{mode:0o600,flag:'wx'});return fs.readFileSync(keyFile);};
  if(fs.existsSync(vaultFile)&&action!=='credentials'){const bytes=fs.readFileSync(vaultFile),decipher=crypto.createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12));decipher.setAuthTag(bytes.subarray(12,28));credentials=JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString());}
  if(action==='credentials'){
    credentials={environment:settings.environment,mode:settings.mode};for(const k of ['clientId','clientSecret','posserial','pososversion','posmodelframework','presharedkey'])credentials[k]=input[k]||'';ETA.validateCredentials(credentials,settings);const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key(),iv),encrypted=Buffer.concat([cipher.update(JSON.stringify(credentials)),cipher.final()]),tmp=vaultFile+'.tmp';fs.writeFileSync(tmp,Buffer.concat([iv,cipher.getAuthTag(),encrypted]),{mode:0o600});fs.renameSync(tmp,vaultFile);fs.appendFileSync(path.join(folder,'government-audit.jsonl'),JSON.stringify({action:'credentialsSaved',actorId:actor.id,at:new Date().toISOString()})+'\n',{mode:0o600});return {ok:true};
  }
  return ETA.run({action,input,settings,credentials,folder,actor,invoice:action==='submit'?state.invoices.find(i=>i.id===input.invoiceId):{},issuer:state.ledger.issuer});
}
module.exports={handle};
