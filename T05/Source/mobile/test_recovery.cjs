'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {start}=require('./phone.cjs');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'t05-'));
 const dbFile=path.join(dir,'check.sqlite3');
 let service,admin;
 async function open(){
   service=await start({port:0,local:true,dbFile});
   const page=await (await fetch(service.origin+'/')).text();
   admin=page.match(/const ADMIN="([\w-]+)"/)[1];
 }
 async function post(op,data,key=admin){
   return fetch(service.origin+'/'+op,{method:'POST',headers:{Origin:service.origin,'X-Site-Key':key,'Content-Type':'application/json'},body:JSON.stringify(data)})
 }
 try{
  await open();
  const handoff={format:'CF-SITE-1',title:'P1',points:[{name:'A',ref:''}]};
  assert.equal((await post('publish',{id:'',data:handoff})).status,200);
  const before=await (await post('state',{})).json();
  const report={id:before.id,index:0,ver:0,nonce:'sample1',auto:4,reason:'待复核',diff:null,by:'员工 A'};
  assert.equal((await post('result',report,before.invite)).status,200);
  await service.close();service=null;
  await open();
  const after=await (await post('state',{})).json();
  assert.equal(after.points[0].by,'员工 A');
  assert.equal(after.rev,2);
  assert.notEqual(after.invite,before.invite);
  assert.equal((await post('state',{},before.invite)).status,410);
  assert.equal((await post('end',{id:after.id,rev:after.rev})).status,200);
  await service.close();service=null;
  await open();
  assert.equal((await (await post('state',{})).json()).empty,true);
  console.log('PASS: persisted results, rotated invites, explicit close');
 }finally{
  if(service)await service.close();
  if(fs.existsSync(dbFile))fs.unlinkSync(dbFile);
  fs.rmdirSync(dir)
 }
})().catch(e=>{console.error(e);process.exitCode=1});
