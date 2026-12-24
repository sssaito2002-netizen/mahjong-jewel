'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),E=require('../offline/engine');
const rule=E.rule({nekkyou:true,gemSelection:[]});
const event=(name,text='m123p123s123z11555')=>({shoupai:text,hupai:[{name,fanshu:2}],fanshu:2,baojia:1});
test('latest all-unlocked five and ten chip roles match each listed award',()=>{
 for(const name of ['一盃口','一気通貫','三色同順','混一色','七対子','対々和','三暗刻','混全帯幺九'])a.equal(E.J.bonus(event(name),25000,null,rule),5,name);
 for(const name of ['三色同刻','二盃口','純全帯幺九'])a.equal(E.J.bonus(event(name),25000,null,rule),10,name);
 for(const name of ['平和','断幺九','混老頭','小三元'])a.equal(E.J.bonus(event(name),25000,null,rule),0,name);
 a.equal(E.J.bonus({...event('平和'),badOpen:true},25000,null,rule),5);
});
test('closed flush is ten including concealed kans; exposed flush is five',()=>{
 for(const text of ['m11223344556677','m12345678911,m1111'])a.equal(E.J.bonus(event('清一色',text),25000,null,rule),10,text);
 for(const text of ['m12345678911,m123-','m12345678911,m111=','m12345678911,m1111+'])a.equal(E.J.bonus(event('清一色',text),25000,null,rule),5,text);
});
test('all eligible roles stack before amethyst multiplier; normal unlocked award remains five',()=>{
 const r=E.rule({nekkyou:true,gemSelection:['amethyst-p','amethyst-s']});
 const h={shoupai:'p0s0',hupai:[{name:'二盃口'},{name:'清一色'}],fanshu:10,baojia:1,badOpen:true};
 const b=E.J.bonusBreakdown(h,25000,null,r);a.equal(b.subtotal,27);a.equal(b.multiplier,3);a.equal(b.perPayer,81);
 a.equal(E.J.bonus(event('二盃口'),25000,'二盃口',E.rule({gemSelection:[]})),5);
});
function game(hard){const g=new E.Game([],null,{nekkyou:hard,gemSelection:[]});g._paipu={log:[[]]};g.model.shan={baopai:[],fubaopai:[]};g.call_players=()=>{};return g;}
test('tobi award is five outside multipliers and recorded for receipts; zero points do not bust',()=>{
 for(const [hard,award]of [[true,5],[false,10]])for(const remaining of [-100,0]){
  const g=game(hard);g.model.defen=[1000,33000,33000,33000];
  const h={l:1,baojia:0,shoupai:'m123p123s123z11555',hupai:[],fanshu:1,fenpei:[remaining-1000,1000-remaining,0,0]};
  g.add_paipu({hule:h});a.equal(h.tobiChips,award);a.deepEqual(h.tobi,remaining<0?[0]:[]);a.deepEqual(g.chips,remaining<0?[-award,award,0,0]:[0,0,0,0]);
 }
});
test('cold pays three from each other player exactly once, normal has no cold award',()=>{
 for(const hard of [true,false]){const g=game(hard);g.cold=true;g.model.defen=[15000,55000,15000,15000];g.jieju();g.jieju();a.deepEqual(g.chips,hard?[-3,9,-3,-3]:[0,0,0,0]);a.equal(g.chips.reduce((n,x)=>n+x,0),0);}
});
