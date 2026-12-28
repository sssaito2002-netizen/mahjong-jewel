'use strict';
const test=require('node:test'),A=require('node:assert/strict'),E=require('../offline/engine'),S=E.Sanma,F=E.Special;
test('満塁ホームラン: prior home run, bust, combined and all-opponent bust',()=>{
 A.equal(F.homeRunFactor([false,false,false],0,1,[]),1);
 A.equal(F.homeRunFactor([true,false,false],0,1,[]),2);
 A.equal(F.homeRunFactor([false,false,false],0,1,[1]),2);
 A.equal(F.homeRunFactor([true,false,false],0,1,[1]),4);
 A.equal(F.homeRunFactor([true,false,false],0,1,[1,2]),6);
 A.deepEqual(F.homeRunNext([false,true,true],[0],[1]),[true,false,true]);
});
test('四麻: custom jewels and flowers can coexist; entire live wall is drawn without indicators',()=>{
 const c=E.CustomFour.validate({version:1,name:'花宝石',tiles:[],gemSelection:['ruby'],flowerCopies:2,noDeadWall:true,homeRun:true});
 const rule=E.rule({customFour:c}),w=new E.M.Shan(rule),tiles=[];
 A.equal(w.paishu,136);A.deepEqual(w.baopai,[]);
 while(w.paishu)tiles.push(w.zimo());
 A.equal(tiles.length,136);A.equal(w.flowers.flat().length,8);A.ok(tiles.some(t=>rule.gemTiles[t]?.id==='ruby'));
 A.equal(w.paishu,0);A.throws(()=>E.CustomFour.validate({...c,flowerCopies:3}));
});
test('三麻: flowers and no dead wall; existing bingo compatible with home run',()=>{
 const c=S.Custom.validate({...S.Custom.defaults(),flowerCopies:2,noDeadWall:true,homeRun:true}),g=new S.Game({customSanma:c});
 A.equal(g.dead.length,0);A.deepEqual(g.indicators,[]);A.equal(g.hands.map(h=>E.J.rawTiles(h.toString()).length).reduce((a,b)=>a+b),40);
 A.equal(g.flowers.flat().length+g.wall.filter(t=>t[0]==='f').length,8);
 A.ok(S.Custom.validate({...S.Custom.bingo(),homeRun:true}).homeRun);
 A.throws(()=>S.Custom.validate({...S.Custom.bingo(),mighty:true}));
});
test('少牌基本: 12 physical tiles plus virtual tile on actual draw and ron',()=>{
 const c=S.Custom.mighty(),g=new S.Game({customSanma:c}),tiles=['p1','p2','p3','p4','p5','p6','s1','s2','s3','z5','z5','z5'],h=new E.M.Shoupai(tiles),args={customSanma:c,rule:S.rule({},c),seat:1};
 A.deepEqual(g.hands.map(h=>E.J.rawTiles(h.toString()).length).sort(),[12,12,13]);
 A.ok(g.waits(h).includes('z1'));
 const win=S.score({...args,hand:h.clone().zimo('z1')});
 A.ok(win);A.equal(win.mightyAs,'z1');A.equal(E.J.rawTiles(win.physical).length,13);
 const ron=S.score({...args,hand:h,ron:'z1+'});A.ok(ron);A.equal(E.J.rawTiles(ron.physical).length,13);
});
