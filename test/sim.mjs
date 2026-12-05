import * as P from '../src/poker.js';
let seed=1; const rng=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
// evaluator checks
const bh=c=>P.bestHand(c.split(' ')).name;
console.log(bh('As Ks Qs Js Ts 2d 3c'), bh('Ah 2d 3c 4s 5h Kd Kc'), bh('Ah Ad Ac Kd Ks 2c 3c'), bh('2h 2d 3c 3s 4h 4d 9c'));
for (let g=0; g<300; g++){
  const t=P.createTable();
  const n=2+g%5;
  for(let i=0;i<n;i++) t.players['p'+i]={id:'p'+i,nick:'P'+i,seat:i,chips:200+Math.floor(rng()*1500),connected:true,sitOut:false};
  const total=()=>Object.values(t.players).reduce((a,p)=>a+p.chips,0)+(t.hand&&t.hand.stage!=='showdown'?Object.values(t.hand.seats).reduce((a,s)=>a+s.total,0):0);
  const T0=Object.values(t.players).reduce((a,p)=>a+p.chips,0);
  for(let hnum=0;hnum<60;hnum++){
    if(!P.startHand(t,rng)) break;
    let guard=0;
    while(t.hand.stage!=='showdown'){
      if(++guard>200) throw new Error('loop');
      const s=t.hand.toAct; const la=P.legalActions(t,s);
      if(!la) throw new Error('no legal '+JSON.stringify(t.hand.stage)+' '+s);
      const r=rng(); let a;
      if(r<0.15) a={type:'fold'}; else if(r<0.6) a={type:la.canCheck?'check':'call'}; else if(r<0.9&&la.canRaise) a={type:'raise',amount:la.minRaiseTo+Math.floor(rng()*100)}; else a={type:'allin'};
      const res=P.act(t,s,a); if(!res.ok) throw new Error(res.err+JSON.stringify(a)+JSON.stringify(la));
      if(total()!==T0) throw new Error('chips mid '+total()+' '+T0);
    }
    if(total()!==T0) throw new Error('chips end '+total()+' '+T0);
    if(t.hand.board.length!==5 && Object.values(t.hand.seats).filter(x=>!x.folded).length>1) throw new Error('board');
  }
}
console.log('sim ok');
