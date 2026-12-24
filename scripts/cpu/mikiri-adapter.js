'use strict';
// Only the acting player's private tiles and publicly observed events are encoded.
const E=require('../../offline/engine'),{M,J}=E;
const normal=t=>M.Shoupai.normal_pai(t).slice(0,2);
function tile(t){if(!t||t==='?')return '?';const n=normal(t);return n[0]==='z'?['','E','S','W','N','P','F','C'][+n[1]]:n[1]+n[0];}
function fromTile(t){return /^[1-9][mps]r?$/.test(t)?t[1]+t[0]:({E:'z1',S:'z2',W:'z3',N:'z4',P:'z5',F:'z6',C:'z7'})[t];}
function meld(actor,m,players){const chars=[...m.slice(1)],mark=chars.findIndex(c=>/[+=-]/.test(c)),all=chars.filter(c=>/[0-9A-G]/.test(c)).map(c=>m[0]+c);if(mark<0)return {type:'ankan',actor,consumed:all.map(tile)};const target=(actor+(players===3?(chars[mark]==='+'?1:2):({'+':1,'=':2,'-':3})[chars[mark]]))%players;if(all.length===4&&mark<chars.length-1)return {type:'kakan',actor,pai:tile(all.at(-1)),consumed:all.slice(0,3).map(tile)};const called=mark-1;return {type:all.length===4?'daiminkan':new Set(all.map(normal)).size===1?'pon':'chi',actor,target,pai:tile(m[0]+chars[called]),consumed:all.filter((_,i)=>i!==called).map(tile)};}
function discard(events,actor,t,riichi=false){if(riichi||t.endsWith('*'))events.push({type:'reach',actor});events.push({type:'dahai',actor,pai:tile(t),tsumogiri:t.includes('_')});if(riichi||t.endsWith('*'))events.push({type:'reach_accepted',actor});}
class FourHistory{
 constructor(){this.events=[];this.round=0;}
 observe(msg,p){if(msg.qipai){this.round++;const q=msg.qipai;this.events=[{type:'start_kyoku',bakaze:['E','S','W','N'][q.zhuangfeng],dora_marker:tile(q.baopai),kyoku:q.jushu+1,honba:q.changbang,kyotaku:q.lizhibang,oya:0,scores:q.defen,tehais:q.shoupai.map((h,l)=>l===p._menfeng?J.rawTiles(h.split(',')[0]).map(tile):Array(13).fill('?'))}];}else if(msg.zimo||msg.gangzimo){const z=msg.zimo||msg.gangzimo;this.events.push({type:'tsumo',actor:z.l,pai:z.l===p._menfeng?tile(z.p):'?'});}else if(msg.dapai)discard(this.events,msg.dapai.l,msg.dapai.p);else if(msg.fulou)this.events.push(meld(msg.fulou.l,msg.fulou.m,4));else if(msg.gang)this.events.push(meld(msg.gang.l,msg.gang.m,4));else if(msg.kaigang)this.events.push({type:'dora',dora_marker:tile(msg.kaigang.baopai)});}
}
function sanmaEvents(g,self){const records=g.replayRecord.events;let at=records.length-1;while(at>=0&&records[at].type!=='qipai')at--;if(at<0)throw Error('missing round start');const q=records[at].data;const events=[{type:'start_kyoku',bakaze:q.hand>3?'S':'E',dora_marker:tile(q.indicators[0]),kyoku:(q.hand-1)%3+1,honba:q.honba,kyotaku:q.sticks,oya:q.dealer,scores:q.points,tehais:q.hands.map((h,id)=>id===self?J.rawTiles(h.split(',')[0]).map(tile):Array(13).fill('?'))}];for(const r of records.slice(at+1)){const d=r.data;if(r.type==='zimo'||r.type==='gangzimo')events.push({type:'tsumo',actor:d.playerId,pai:d.playerId===self?tile(d.tile):'?'});else if(r.type==='action'){const a=d.reply;if(a.discard)discard(events,d.playerId,a.discard,a.riichi);else if(a.pon)events.push(meld(d.playerId,a.pon,3));else if(a.nuki)events.push({type:'kita',actor:d.playerId,pai:'N'});}else if(r.type==='kan'){events.push(meld(d.playerId,d.meld,3));events.push({type:'dora',dora_marker:tile(d.indicators.at(-1))});}}return events;}
function mapAction(a,options){if(!a)return null;const t=fromTile(a.pai||''),type=a.type;
 if(type==='dahai'||type==='reach_dahai')return options.find(o=>{const cut=o.reply.dapai||o.reply.discard;return cut&&normal(cut)===t&&(!!(o.reply.riichi||cut.endsWith('*')))===(type==='reach_dahai')&&!o.reply.open;})?.reply;
 if(type==='hora')return options.find(o=>o.reply.hule||o.reply.win)?.reply;
 if(type==='none')return options.find(o=>o.reply.pass||Object.keys(o.reply).length===0)?.reply;
 if(type==='kita')return options.find(o=>o.reply.nuki)?.reply;
 if(['pon','chi','daiminkan','ankan','kakan'].includes(type)){const want=[...(a.consumed||[]),...(a.pai?[a.pai]:[])].map(fromTile).sort().join(',');return options.find(o=>{const text=o.reply.fulou||o.reply.gang||o.reply.pon||o.reply.kan;return typeof text==='string'&&J.rawTiles(text).map(normal).sort().join(',')===want;})?.reply;}return null;
}
function select(result,options){for(const x of result.top_k||[]){const reply=mapAction(x.mjai,options);if(reply)return reply;}return mapAction(result.reply,options);}
module.exports={tile,fromTile,meld,FourHistory,sanmaEvents,mapAction,select};
