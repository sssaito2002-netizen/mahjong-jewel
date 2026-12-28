'use strict';
// Optional mechanics shared by the three- and four-player engines.
function flag(value,key){if(value[key]!==undefined&&typeof value[key]!=='boolean')throw Error(key+' の設定が不正です');return value[key]===true;}
function flowers(value){const n=value??0;if(![0,1,2].includes(n))throw Error('花牌は0・4・8枚です');return n;}
function homeRunFactor(status,winner,payer,busted){const all=status.every((v,i)=>i===winner||!v&&busted.includes(i));if(status[winner]&&all)return 6;return (status[winner]?2:1)*(!status[payer]&&busted.includes(payer)?2:1);}
function homeRunNext(status,winners,losers){return status.map((value,id)=>winners.includes(id)?true:losers.includes(id)?false:value);}
function candidates(M,J,hand,playable){const counts=new Map();for(const t of J.rawTiles(hand.toString())){const n=M.Shoupai.normal_pai(t).slice(0,2);counts.set(n,(counts.get(n)||0)+1);}const out=[];for(const s of ['m','p','s','z'])for(let n=1;n<=(s==='z'?7:9);n++){const t=s+n;if(!playable(t)||(counts.get(t)||0)>=4)continue;const h=hand.clone();h._bingpai[s][n]++;out.push([t,h]);}return out;}
function mightyShanten(M,J,hand,playable){let best=13;for(const [,h] of candidates(M,J,hand,playable)){best=Math.min(best,M.Util.xiangting(h));if(best===-1)break;}return best;}
function mightyWaits(M,J,hand,playable){if(hand._zimo)return [];const out=new Set();for(const [,h] of candidates(M,J,hand,playable)){for(const t of M.Util.tingpai(h)||[]){if(!playable(t))continue;try{const x=h.clone().zimo(t);const count=J.rawTiles(x.toString()).map(t=>M.Shoupai.normal_pai(t).slice(0,2)).filter(v=>v===t).length;if(count<=4&&M.Util.xiangting(x)<0)out.add(t);}catch{}}}return [...out].sort();}
module.exports={flag,flowers,homeRunFactor,homeRunNext,candidates,mightyShanten,mightyWaits};
