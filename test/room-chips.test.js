'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),chips=require('../offline/room-chips'),E=require('../offline/engine');
test('room totals count completed matches once, stack rank plus bonus, and allow fractional point settlement',()=>{
 const r={},rows=[{id:0,rankChips:50,bonusChips:4},{id:1,rankChips:25,bonusChips:-4},{id:2,rankChips:-25},{id:3,rankChips:-50}];chips.settle(r,'a',rows);a.equal(chips.settle(r,'a',rows),false);a.deepEqual(chips.view(r,4),{completedMatches:1,totals:[54,21,-25,-50]});chips.settle(r,'b',[{id:0,rankChips:1/3},{id:1,rankChips:2/3},{id:2,rankChips:-1}]);a.equal(chips.view(r,4).completedMatches,2);a(Math.abs(chips.view(r,4).totals.reduce((n,x)=>n+x))<1e-6);
 a.throws(()=>chips.settle(r,'bad',[{id:0,bonusChips:10}]));a.throws(()=>chips.settle(r,'nan',[{id:0,bonusChips:NaN}]));
});
test('four-player room broadcasts cumulative chips through the next lobby and next game without double counting',()=>{
 const {Rooms}=require('../online/rooms'),rs=new Rooms({turnMs:999999});try{const h=rs.create('親'),g=rs.join(h.room,'子'),{r,m}=rs.auth(h.room,h.token),other=rs.auth(g.room,g.token).m;for(const who of [m,other])rs.command(r,who,{type:'ready',ready:true});rs.command(r,m,{type:'start'});r.game.stop();const p={defen:[40000,30000,20000,10000],rank:[1,2,3,4],bonusChips:[4,-4,0,0],log:[]};r.game._paipu=p;r.game._callback(p);r.game._callback(p);a.deepEqual(m.events.filter(e=>e.type==='lobby').at(-1).data.roomChips,{completedMatches:1,totals:[54,21,-25,-50]});const id=r.matchId;rs.command(r,m,{type:'next',matchId:id});rs.command(r,other,{type:'next',matchId:id});rs.command(r,m,{type:'start'});a.equal(m.events.filter(e=>e.type==='lobby').at(-1).data.roomChips.completedMatches,1);}finally{rs.close();}
});
function table(kind='sanma'){const {TableRooms}=require('../online/table-rooms'),rs=new TableRooms({turnMs:999999,cpuMs:1}),h=rs.create('親',kind),g=rs.join(h.room,'子',kind),{r,m}=rs.auth(h.room,h.token),other=rs.auth(g.room,g.token).m;let seq=0;const command=(who,b)=>rs.command(r,who,{id:String(++seq),revision:r.revision,...b});command(m,{type:'ready',ready:true});command(other,{type:'ready',ready:true});command(m,{type:'start'});clearTimeout(r.timer);return {rs,r,m,other,command};}
test('sanma final confirmation settles totals, and again retains them in the lobby',()=>{
 const {rs,r,m,other,command}=table();try{r.game.phase='roundEnd';r.acks.add(other.id);r.game.act=()=>{r.game.phase='finished';r.game.results=[{id:0,rankChips:20,bonusChips:3},{id:1,rankChips:0,bonusChips:-3},{id:2,rankChips:-20,bonusChips:0}];};command(m,{type:'next'});a.deepEqual(rs.view(r,m).roomChips,{completedMatches:1,totals:[23,-3,-20]});rs.settleChips(r);command(m,{type:'again'});a.deepEqual(rs.view(r,other).roomChips,{completedMatches:1,totals:[23,-3,-20]});}finally{rs.close();}
});
test('CPU finishing sanma also commits the room total',async()=>{
 const {rs,r,m}=table();try{r.game.turn=2;r.game.phase='turn';r.game.actions=()=>[{reply:{win:true}}];r.game.act=()=>{r.game.phase='finished';r.game.results=[{id:0,rankChips:20},{id:1,rankChips:0},{id:2,rankChips:-20}];};const prior=E.Sanma.cpu;E.Sanma.cpu=()=>({win:true});try{rs.schedule(r);await new Promise(done=>setTimeout(done,20));a.equal(rs.view(r,m).roomChips.completedMatches,1);}finally{E.Sanma.cpu=prior;}}finally{rs.close();}
});
test('chinchiro totals use net wins instead of initial stacks, then survive again',()=>{
 const {rs,r,m,command}=table('chinchiro');try{r.game.state.scores=[1005,995];r.game.state.phase='roundEnd';r.game.state.round=1;command(m,{type:'next'});a.deepEqual(rs.view(r,m).roomChips,{completedMatches:1,totals:[5,-5]});command(m,{type:'again'});a.deepEqual(rs.view(r,m).roomChips.totals,[5,-5]);}finally{rs.close();}
});
