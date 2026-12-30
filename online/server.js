'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{Rooms}=require('./rooms'),{TableRooms}=require('./table-rooms');
const {createSessions,EntitlementError}=require('./ios-entitlements');
const {files:iosClientFiles}=require('./ios-client');
function createServer(options={}){
 const rooms=new Rooms(options),tables=new TableRooms(options),root=path.resolve(__dirname,'../public/offline'),rates=new Map(),access=require('./access')({secureCookie:options.accessSecureCookie!==false});
 // Paid production, TestFlight sandbox and existing preview never share room state.
 const paid=new Map(['Production','Sandbox'].map(e=>[e,{rooms:new Rooms(options),tables:new TableRooms(options)}]));
 const subscriptions=createSessions({...(options.iosVerify!==undefined?{verify:options.iosVerify}:{}),...(options.iosNow?{now:options.iosNow}:{}),secureCookie:options.accessSecureCookie!==false});
 const iosFiles=iosClientFiles();
 const publicReleased=options.publicReleased??(process.env.PUBLIC_APP_RELEASED==='true');
 const json=(res,status,value,headers={})=>{if(res.writableEnded||res.destroyed)return;res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(value));};
 const body=async(req,limit=8192)=>{let data='';for await(const chunk of req){data+=chunk;if(Buffer.byteLength(data)>limit)throw new EntitlementError('送信データが大きすぎます',413);}return JSON.parse(data||'{}');};
 const sameOrigin=req=>!req.headers.origin || new URL(req.headers.origin).host===req.headers.host;
 function limit(key,max){const now=Date.now(),rate=rates.get(key)||{at:now,n:0};if(now-rate.at>60000){rate.at=now;rate.n=0;}if(++rate.n>max)return false;if(rates.size>4000)rates.clear();rates.set(key,rate);return true;}
 function sendFile(req,res,file,override,ios){
  const ext=path.extname(file),mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.webmanifest':'application/manifest+json','.md':'text/plain','.txt':'text/plain','.mp3':'audio/mpeg','.wav':'audio/wav'}[ext];
  if(!mime)return json(res,404,{error:'Not found'});
  const send=data=>{if(res.writableEnded||res.destroyed)return;res.writeHead(200,{'Content-Type':mime,'Cache-Control':ios?'private, no-store':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; media-src 'self' blob: data:; frame-ancestors 'none'; base-uri 'self'"});res.end(req.method==='HEAD'?undefined:data);};
  if(override!==undefined)return send(override);
  fs.readFile(file,(err,data)=>{if(err)return json(res,404,{error:'Not found'});send(data);});
 }
 const server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://localhost'),isIOS=url.pathname.startsWith('/ios/');
  const pathname=isIOS?url.pathname.slice(4):url.pathname;
  if(pathname==='/health')return json(res,200,isIOS?{ok:true,tables:true,available:subscriptions.available,protocol:1}:{ok:true,rooms:rooms.rooms.size,tables:true});
  if(!isIOS&&publicReleased){
   // Switch only after confirmed App Store / Google Play availability. The
   // subscribed iPhone route above remains the online game service.
   if(pathname.startsWith('/api/')||!['GET','HEAD'].includes(req.method))return json(res,410,{error:'アプリ版をご利用ください。'});
   res.writeHead(302,{'Location':'https://mahjong-mania.github.io/','Cache-Control':'no-store'});res.end();return;
  }
  if(isIOS&&pathname==='/session'){
   if(req.method!=='POST')return json(res,405,{error:'Method not allowed'});
   if(!sameOrigin(req))return json(res,403,{error:'別のサイトからは操作できません'});
   if(!limit('ios-login:'+req.socket.remoteAddress,60))return json(res,429,{error:'認証が混み合っています。少し待ってください。'});
   const {signedTransaction}=await body(req,32000),issued=await subscriptions.issue(signedTransaction);
   return json(res,200,{ok:true,expiresAt:issued.expiresAt},{'Set-Cookie':issued.cookie});
  }
  let subscription=null, selected={rooms,tables};
  if(isIOS){
   subscription=subscriptions.authorize(req);
   if(!subscription)return json(res,401,{error:'オンライン対戦の契約を確認してください。'});
   selected=paid.get(subscription.environment);
   if(!selected)return json(res,403,{error:'購入環境が不正です。'});
  }else if(await access(req,res,url))return;
  if(pathname.startsWith('/api/')){
   if(!sameOrigin(req))return json(res,403,{error:'別のサイトからは操作できません'});
   if(req.method==='POST'&&!limit(subscription?'ios-action:'+subscription.subject:req.socket.remoteAddress,180))return json(res,429,{error:'操作が多すぎます。少し待ってください'});
   const manager=pathname.startsWith('/api/tables')?selected.tables:selected.rooms;
   const validGame=kind=>manager!==selected.tables||['sanma','chinchiro'].includes(kind);
   if(['/api/rooms','/api/tables'].includes(pathname)&&req.method==='POST'){
    const b=await body(req);if(!validGame(b.game))return json(res,400,{error:'ゲームの種類が不正です'});
    const result=manager.create(subscription?'プレイヤー1':b.name,b.game);
    if(subscription)manager.auth(result.room,result.token).m.subscriptionSubject=subscription.subject;
    return json(res,200,result);
   }
   const match=pathname.match(/^\/api\/(?:rooms|tables)\/([A-F0-9]{8})\/(join|events|command|invite)$/);if(!match)return json(res,404,{error:'Not found'});const [,code,action]=match;
   if(action==='join'&&req.method==='POST'){
    const b=await body(req);if(!validGame(b.game))return json(res,400,{error:'ゲームの種類が不正です'});
    if(subscription){
     const room=manager.room(code);
     if(manager===selected.tables&&room.kind!==b.game)return json(res,400,{error:'ゲームの種類が違います'});
     // Rejoin the same seat after losing a connection or restarting the app;
     // one subscription cannot occupy multiple seats in the same room.
     const prior=room.members.find(m=>m.subscriptionSubject===subscription.subject);
     if(prior){manager.auth(code,prior.token);return json(res,200,{room:code,token:prior.token,self:prior.id,...(room.kind?{game:room.kind}:{})});}
    }
    const result=manager.join(code,subscription?'プレイヤー'+(manager.room(code).members.length+1):b.name,b.game,b.invite);
    if(subscription)manager.auth(code,result.token).m.subscriptionSubject=subscription.subject;
    return json(res,200,result);
   }
   const {r,m}=manager.auth(code,(req.headers.authorization||'').replace(/^Bearer /,''));
   if(subscription&&m.subscriptionSubject!==subscription.subject)return json(res,403,{error:'参加情報が無効です'});
   if(action==='invite'&&req.method==='POST'&&!isIOS)return json(res,200,manager.invitation(r,m,await body(req)));
   if(action==='command'&&req.method==='POST'){manager.command(r,m,await body(req));return json(res,200,{ok:true});}
   if(action==='events'&&req.method==='GET'){
    const after=Number(url.searchParams.get('after')||0);if(!Number.isSafeInteger(after)||after<0)return json(res,400,{error:'取得位置が不正です'});
    let data=manager.events(r,m,after);if(data.events.length)return json(res,200,data);
    if(m.waiters.size>=2)return json(res,429,{error:'同時接続が多すぎます'});
    let timer;const wake=()=>{clearTimeout(timer);m.waiters.delete(wake);
     if(isIOS&&!subscriptions.authorize(req))return json(res,401,{error:'オンライン対戦の契約を再確認してください。'});
     json(res,200,manager.events(r,m,after));};m.waiters.add(wake);timer=setTimeout(wake,20000);timer.unref();res.on('close',()=>{clearTimeout(timer);m.waiters.delete(wake);});return;
   }
   return json(res,405,{error:'Method not allowed'});
  }
  if(!['GET','HEAD'].includes(req.method))return json(res,405,{error:'Method not allowed'});
  const relative=decodeURIComponent(pathname).replace(/^\/+/,''),file=path.resolve(root,relative||'online.html');
  if(!file.startsWith(root+path.sep))return json(res,404,{error:'Not found'});
  if(isIOS){
   // Only the actual online pages and their assets. Legacy nearby or preview
   // routes must not appear as alternatives to paid app access.
   if((path.extname(relative)==='.html'&&!iosFiles.has(relative))||
      /^(nearby|table-peer|multiplayer-gate|test-access-codes|pwa\.js|sw\.js|manifest\.webmanifest)/.test(relative))return json(res,404,{error:'Not found'});
   return sendFile(req,res,file,iosFiles.get(relative),true);
  }
  sendFile(req,res,file,undefined,false);
 }catch(error){json(res,error instanceof EntitlementError?error.status:400,{error:error instanceof SyntaxError?'入力データが不正です':error.message});}});
 const all=[{rooms,tables},...paid.values()];
 const cleanup=setInterval(()=>{for(const group of all){group.rooms.expire();group.tables.expire();}subscriptions.prune();},60000);cleanup.unref();
 server.on('close',()=>{clearInterval(cleanup);for(const group of all){group.rooms.close();group.tables.close();}});
 return {server,rooms,tables,paid};
}
if(require.main===module){const {server}=createServer();server.listen(Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log('宝石麻雀 online server started'));}
module.exports={createServer};
