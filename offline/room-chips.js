'use strict';
// Room lifetime, fixed-seat chip totals. Only completed matches are counted.
function settle(room,matchId,rows){
 if(!matchId||!Array.isArray(rows)||!rows.length)throw Error('累積する対局結果が不正です');
 if(room.chipMatchIds?.has(matchId))return false;
 const ids=new Set(),delta=rows.map(row=>{const n=(row.rankChips??0)+(row.bonusChips??0);if(!Number.isSafeInteger(row.id)||row.id<0||row.id>19||ids.has(row.id)||(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER))throw Error('累積するチップ枚数が不正です');ids.add(row.id);return [row.id,n];});
 if(Math.abs(delta.reduce((n,[,v])=>n+v,0)) > 1e-6)throw Error('チップ収支の合計が0ではありません');
 const totals=(room.chipTotals||[]).slice();for(const [id,n]of delta){totals[id]=(totals[id]||0)+n;if((!Number.isFinite(totals[id])||Math.abs(totals[id])>Number.MAX_SAFE_INTEGER))throw Error('累積チップ枚数が上限を超えました');}
 room.chipTotals=totals;room.chipMatchIds??=new Set();room.chipMatchIds.add(matchId);return true;
}
function view(room,count){return {completedMatches:room.chipMatchIds?.size||0,totals:Array.from({length:count},(_,i)=>room.chipTotals?.[i]||0)};}
module.exports={settle,view};
