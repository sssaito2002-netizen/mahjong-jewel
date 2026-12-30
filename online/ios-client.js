'use strict';
// Wrap only the iOS route copies of the existing clients. Browser preview and
// Android continue to use their existing endpoints and auth.
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'../public/offline');
const read=name=>fs.readFileSync(path.join(ROOT,name),'utf8');
const fetcher=`async function iosFetch(path,body,session){
 const opts={method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(session?{Authorization:'Bearer '+session.token}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',credentials:'same-origin'};
 let res=await fetch('/ios'+path,opts);
 if(res.status===401&&globalThis.HousekiOnline){const result=await HousekiOnline.refresh();if(result?.ok)res=await fetch('/ios'+path,opts);}
 const data=await res.json();if(!res.ok)throw Error(data.error||'通信に失敗しました');return data;
}\n`;
function replaceBetween(src,start,end,replacement) {
 const a=src.indexOf(start),b=src.indexOf(end,a+start.length);
 if(a<0||b<0)throw Error('iOS client source no longer matches '+start);
 return src.slice(0,a)+replacement+src.slice(b);
}
function stripScripts(html,names){
 for(const name of names)html=html.replace(new RegExp('<script\\s+src=["\\\']'+name.replaceAll('.','\\.')+'(?:\\?[^"\\\']*)?["\\\'][^>]*>\\s*</script>','g'),'');
 return html;
}
function files(){
 const fourHTML=stripScripts(read('online.html'),['test-access-codes.js','multiplayer-gate.js','pwa.js'])
  .replace(/<link rel="manifest"[^>]*>/g,'').replace('ルーム対戦・試作版','オンライン対戦')
  .replace('人間2〜4人＋空席CPU。無料サーバーは起動に約1分かかる場合があります。サーバー再起動時は途中対局を復元できません。','人間2〜4人＋空席CPU。合言葉で参加してください。通信が切れた場合は再接続します。サーバー再起動時はルームを作り直してください。')
  .replace('href="index.html">オフライン対局へ','href="home.html">ホームへ')
  .replace(/<label>名前[\s\S]*?<input id="online-name"[^>]*><\/label>/,'')
  .replace('人間2〜4人＋空席CPU。合言葉で参加してください。','人間2〜4人＋空席CPU。名前の登録は不要です。合言葉で参加してください。');
 let four=replaceBetween(read('online.js'),'async function api(path,body){','function roomPath',fetcher+'async function api(path,body){return iosFetch(path,body,onlineSession);}\n');
 four=four.replace("const name=$('online-name').value.trim(),code=","const name='',code=").replace("(globalThis.NearbyTransport?'近距離接続中：':'接続中：')","'接続中：'").replace("globalThis.NearbyTransport?null:JSON.parse","JSON.parse");
 // Handle stale room after server restart, but retry connection loss.
 four=four.replace("catch(e){onlineState('再接続中：'+e.message);await new Promise(r=>setTimeout(r,3000));}","catch(e){if(/ルームが見つかりません|参加情報が無効です/.test(e.message)){onlineSession=null;sessionStorage.removeItem('houseki-room');$('join-form').hidden=false;$('room-info').hidden=true;$('game-area').hidden=true;$('online-lobby').hidden=false;onlineState('以前のルームは終了しました。新しいルームを作成するか、合言葉で参加してください。');break;}onlineState('再接続中：'+e.message);await new Promise(r=>setTimeout(r,3000));}");
 let tableHTML=stripScripts(read('table-online.html'),['test-access-codes.js','multiplayer-gate.js','pwa.js','table-peer.js'])
  .replace(/<link rel="manifest"[^>]*>/g,'').replace(/<link rel="stylesheet" href="multiplayer-gate\.css[^>]*>/g,'').replace(/<section id="remote-server"[\s\S]*?<\/section>/,'')
  .replace(/<section id="nearby-connection"[\s\S]*?<\/section>/,'')
  .replace(/<label>名前[\s\S]*?<input id="online-name"[^>]*><\/label>/,'')
  .replace('名前を入力してルームを作るか、参加してください。','名前の登録は不要です。ルームを作成するか、合言葉で参加してください。');
 let table=read('table-online.js').replace("near=params.get('connection')==='near'","near=false")
 .replace("(near?'近距離':'遠距離')","'オンライン対戦'").replace("const name=$('online-name').value.trim(),code=","const name='',code=");
 table=replaceBetween(table,'async function request(path,body){','async function command',fetcher+'async function request(path,body){return iosFetch(path,body,session);}\n');
 table=replaceBetween(table,'function serverLink(){','globalThis.TableOnline=',
  `globalThis.tableKind=kind;
   try{session=JSON.parse(sessionStorage.getItem(key)||'null');if(session)poll();}catch{status('参加情報を読み込めません。');}
   $('create-room').disabled=false;$('join-room').disabled=false;\n`);
 // Do not share browser preview links. A code is sufficient for another subscribed app user.
 const roomInvite=`'use strict';(()=>{function mount({container,room,phase}){let panel=document.getElementById('room-invitation');if(!panel){panel=document.createElement('section');panel.id='room-invitation';const p=document.createElement('p');p.id='room-code-share';const b=document.createElement('button');b.textContent='合言葉をコピー';b.onclick=async()=>{try{await navigator.clipboard.writeText(panel.dataset.room);b.textContent='コピーしました';}catch{b.textContent='上の合言葉を共有してください';}};panel.append(p,b);container.append(panel);}panel.dataset.room=room;panel.hidden=phase!=='lobby';document.getElementById('room-code-share').textContent='友人に合言葉を共有：'+room;}globalThis.RoomInvite={mount,consume(){},tokenFor(){return undefined;},pending:null};})();`;
 return new Map([['online.html',fourHTML],['online.js',four],['table-online.html',tableHTML],['table-online.js',table],['room-invite.js',roomInvite]]);
}
module.exports={files};
