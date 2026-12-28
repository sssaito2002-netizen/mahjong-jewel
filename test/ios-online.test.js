'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{once}=require('node:events');
const {createServer}=require('../online/server'),{createVerifier,createSessions,BUNDLE,PRODUCT}=require('../online/ios-entitlements');
const {files}=require('../online/ios-client');
const token=payload=>['eyJhbGciOiJFUzI1NiJ9',Buffer.from(JSON.stringify(payload)).toString('base64url'),'signature'].join('.');
const NOW=1700000000000;
test('Apple status gate rejects wrong app, product, environment, signature, expired and revoked subscriptions',async()=>{
 const good={bundleId:BUNDLE,productId:PRODUCT,environment:'Production',type:'Auto-Renewable Subscription',originalTransactionId:'1234',expiresDate:NOW+3600000};
 let latest={...good},status=1,submitted={...good},failSignature=false,failAPI=false;
 const ver=createVerifier({now:()=>NOW,instances:new Map([['Production',{
  verifier:{async verifyAndDecodeTransaction(j){if(failSignature)throw Error('invalid signature');return j==='latest'?latest:submitted;}},
  client:{async getAllSubscriptionStatuses(id){assert.equal(id,'1234');if(failAPI)throw Error('Apple unavailable');return {data:[{lastTransactions:[{status,originalTransactionId:'1234',signedTransactionInfo:'latest'}]}]};}}
 }]])});
 const signed=token({environment:'Production'});
 assert.match((await ver(signed)).subject,/^Production:[a-f0-9]{64}$/);
 for(const bad of [{productId:'other'},{bundleId:'other'},{environment:'Sandbox'},{type:'Non-Consumable'},{originalTransactionId:'not-number'}]){
  submitted={...good,...bad};await assert.rejects(()=>ver(signed));
 }submitted={...good};
 for(const bad of [{expiresDate:NOW},{revocationDate:NOW-1},{isUpgraded:true},{productId:'other'},{originalTransactionId:'9999'}]){
  latest={...good,...bad};await assert.rejects(()=>ver(signed));
 }latest={...good};
 for(const invalid of [2,3,4,5]){status=invalid;await assert.rejects(()=>ver(signed));}
 status=1;failSignature=true;await assert.rejects(()=>ver(signed));failSignature=false;failAPI=true;await assert.rejects(()=>ver(signed),e=>e.status===503);
 await assert.rejects(()=>ver(token({environment:'Xcode'})));
});
test('iOS sessions are short-lived, capped by paid expiry; unconfigured production fails closed',async()=>{
 let now=NOW;
 const s=createSessions({verify:async()=>({subject:'Production:1',environment:'Production',expiresAt:NOW+5000}),now:()=>now});
 const r=await s.issue('signed');assert.match(r.cookie,/HttpOnly; SameSite=Strict/);assert.match(r.cookie,/Secure/);
 const req={headers:{cookie:r.cookie.split(';')[0]}};
 assert.equal(s.authorize(req).subject,'Production:1');now+=5001;assert.equal(s.authorize(req),null);
 await assert.rejects(()=>createSessions({verify:null}).issue('anything'),e=>e.status===503);
});
test('paid routes have no preview password, connection URL or nearby workflow',()=>{
 const f=files();for(const name of ['online.html','table-online.html']){const content=f.get(name);assert.doesNotMatch(content,/test-access-codes|multiplayer-gate|table-peer\.js|id="nearby-connection"|id="remote-server"|id="online-name"|試作版/);}
 for(const name of ['online.js','table-online.js'])assert.match(f.get(name),/fetch\('\/ios'\+path/);
 assert.match(f.get('room-invite.js'),/合言葉をコピー/);
});
test('actual HTTP: authenticated production and sandbox rooms are isolated, resume same seat, private prompts and server actions',async()=>{
 let now=NOW;const {server,paid}=createServer({iosNow:()=>now,iosVerify:async jws=>{
  if(!['a','b','sand'].includes(jws))throw new Error('invalid test proof');
  const environment=jws==='sand'?'Sandbox':'Production';
  return {subject:environment+':'+jws,environment,expiresAt:NOW+3600000};
 },turnMs:60000,callMs:60000,confirmMs:60000,cpuMs:60000,accessSecureCookie:false});
 server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
 const request=async(path,{cookie,token,body}={})=>{const res=await fetch(base+path,{method:body?'POST':'GET',headers:{...(cookie?{Cookie:cookie}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:res.status,data:(res.headers.get('content-type')||'').includes('json')?await res.json():await res.text(),cookie:res.headers.get('set-cookie')?.split(';')[0]};};
 const login=async jws=>{const r=await request('/ios/session',{body:{signedTransaction:jws}});assert.equal(r.status,200);return r.cookie;};
 try{
  assert.equal((await request('/ios/health')).data.available,true);
  assert.equal((await request('/ios/online.html')).status,401);
  assert.equal((await request('/ios/api/rooms',{body:{name:'unpaid'}})).status,401);
  const a=await login('a'),b=await login('b'),sand=await login('sand');
  assert.equal((await request('/ios/online.html',{cookie:a})).status,200);
  assert.equal((await request('/ios/nearby.html',{cookie:a})).status,404);
  const made=(await request('/ios/api/rooms',{cookie:a,body:{name:'A'}})).data;
  assert.match(made.room,/^[A-F0-9]{8}$/);assert.equal(paid.get('Production').rooms.room(made.room).members[0].name,'プレイヤー1');
  assert.equal((await request('/ios/api/rooms/'+made.room+'/join',{cookie:sand,body:{name:'Sandbox'}})).status,400);
  assert.equal((await request('/api/rooms/'+made.room+'/join',{cookie:a,body:{name:'No'}})).status,401);
  const joined=(await request('/ios/api/rooms/'+made.room+'/join',{cookie:b,body:{name:'B'}})).data;
  assert.equal(joined.self,1);assert.equal(paid.get('Production').rooms.room(made.room).members[1].name,'プレイヤー2');
  const again=(await request('/ios/api/rooms/'+made.room+'/join',{cookie:await login('b'),body:{name:'B'}})).data;
  assert.equal(again.token,joined.token);assert.equal(again.self,1);
  assert.equal((await request('/ios/api/rooms/'+made.room+'/events',{cookie:b,token:made.token})).status,403);
  for(const [c,m]of [[a,made],[b,joined]])assert.equal((await request('/ios/api/rooms/'+made.room+'/command',{cookie:c,token:m.token,body:{type:'ready',ready:true}})).status,200);
  assert.equal((await request('/ios/api/rooms/'+made.room+'/command',{cookie:a,token:made.token,body:{type:'start'}})).status,200);
  const room=paid.get('Production').rooms.room(made.room);assert.equal(room.phase,'playing');
  for(let i=0;i<100&&!room.members.every(m=>m.events.some(e=>e.type==='game'&&e.data.qipai));i++)await new Promise(r=>setTimeout(r,25));
  // At least one actual game event is sent with only the recipient's hand.
  for(const [c,m]of [[a,made],[b,joined]]){
   const r=await request('/ios/api/rooms/'+made.room+'/events?after=0',{cookie:c,token:m.token});
   assert.equal(r.status,200);const deal=r.data.events.find(e=>e.type==='game'&&e.data.qipai);
   assert.ok(deal);assert.equal(deal.data.qipai.shoupai.filter(Boolean).length,1);
   assert.ok(!JSON.stringify(r.data).includes(m===made?joined.token:made.token));
  }
  // Sanma is a distinct server-authoritative game, same simple room-code flow.
  const t=(await request('/ios/api/tables',{cookie:a,body:{name:'A',game:'sanma'}})).data;
  const u=(await request('/ios/api/tables/'+t.room+'/join',{cookie:b,body:{name:'B',game:'sanma'}})).data;
  for(const [c,m]of [[a,t],[b,u]])assert.equal((await request('/ios/api/tables/'+t.room+'/command',{cookie:c,token:m.token,body:{type:'ready',ready:true,id:'ready'+m.self}})).status,200);
  assert.equal((await request('/ios/api/tables/'+t.room+'/command',{cookie:a,token:t.token,body:{type:'start',id:'start'}})).status,200);
  const s=paid.get('Production').tables.room(t.room);assert.equal(s.phase,'playing');
  const state=(await request('/ios/api/tables/'+t.room+'/events?after=0',{cookie:b,token:u.token})).data.events.at(-1).data.state;
  assert.equal(state.hands[0].text,null);assert.ok(state.hands[1].text);
  now+=10*60*1000+1;assert.equal((await request('/ios/api/tables/'+t.room+'/events',{cookie:b,token:u.token})).status,401);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test('public release switch redirects legacy web only after enabled, without closing the iOS route',async()=>{
 const {server}=createServer({publicReleased:true,iosVerify:null});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 try{
  const r=await fetch(base+'/',{redirect:'manual'});assert.equal(r.status,302);assert.equal(r.headers.get('location'),'https://mahjong-mania.github.io/');
  assert.equal((await fetch(base+'/api/rooms',{method:'POST',body:'{}'})).status,410);
  assert.equal((await fetch(base+'/ios/health')).status,200);
  assert.equal((await fetch(base+'/ios/online.html')).status,401);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
