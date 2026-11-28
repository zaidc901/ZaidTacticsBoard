// Match results are generated once and persisted before their animation begins.
function simulateUnitedMatch(ev,team,formation,managerName,opponent,random=Math.random){
 const slots=FORMATIONS[formation],m=MANAGERS.find(x=>x.name===managerName);
 const weights={GK:[0,1.3],CB:[.1,1.2],RB:[.25,.9],LB:[.25,.9],DM:[.4,.9],CM:[.7,.5],AM:[1,.15],RM:[.9,.4],LM:[.9,.4],RW:[1,.1],LW:[1,.1],ST:[1.2,.05]};
 const line=side=>{let sum=0,n=0;slots.forEach((s,i)=>{let w=weights[s[0]][side];sum+=(ev.per[i]?.value||40)*w;n+=w});return sum/n};
 const rate=gap=>1.45/90*Math.exp(gap>0?.075*9*Math.tanh(gap/9):.075*gap);
 const attack=line(0),defence=line(1);let us=0,them=0,twoDown=false;const events=[],scorers=[];
 const emit=(minute,text,kind='')=>events.push({minute,text,kind,score:[us,them]});
 const scorer=()=>{const ws={GK:0,CB:.4,RB:.5,LB:.5,DM:.7,CM:1.6,AM:3,RM:2,LM:2,RW:3.5,LW:3.5,ST:6};const bag=team.map((id,i)=>{const p=PLAYERS.find(x=>x.id===id);return {p,w:Math.min(ws[slots[i][0]],Math.max(...p.pos.map(pos=>ws[pos])))*(ev.per[i].value/80)}});let roll=random()*bag.reduce((n,x)=>n+x.w,0);return (bag.find(x=>(roll-=x.w)<=0)||bag.at(-1)).p};
 const play=minute=>{let ph=rate(attack-opponent.strength),pa=rate(opponent.strength-defence);if(!PLAYERS.find(p=>p.id===team[0]).pos.includes('GK'))pa=Math.max(pa*4,3.6/90);
 if(m?.late&&minute>=75)ph*=1.35;if(m?.counter&&them>us)ph*=1.25;
 if(opponent.trait==='Relentless'&&them===0)pa*=1+Math.floor(minute/15)*.07;
 if(opponent.trait==='Never beaten'&&them<us&&minute>=75)pa*=1.5;
 if(opponent.trait==='Fearless youth'&&minute>=60)pa*=1.18;
 if(opponent.trait==='Wide threat'&&minute>=50)pa*=1.12;
 if(opponent.trait==='Last chance'&&minute>=75)pa*=1.2;
 if(opponent.trait==='Law of the land')pa*=1.08;
 if(opponent.trait==='The breakthrough'&&ev.shape>0)pa*=1+Math.min(.2,ev.shape/40);
 if(opponent.trait==='One last title'&&them<us)pa*=1.2;
 if(opponent.trait==='European night'&&ev.chem<40)pa*=1.12;
 if(opponent.trait==='Cup final focus'){if(minute<=25)pa*=1.15;if(them>us)ph*=.92}
 if(random()<ph){us++;const p=scorer();scorers.push(p.name);emit(minute,p.name+' finds the net!','goal')}
 else if(random()<pa){them++;const name=opponent.key[Math.floor(random()*opponent.key.length)];emit(minute,name+' scores for '+opponent.name+'.','against')}
 else if(minute%15===0)emit(minute,minute===45?'Half-time. '+(us===them?'All to play for.':us>them?'Keep the momentum.':'There is still time.'):'Both sides searching for an opening.');
 twoDown ||= them-us>=2;
 };
 emit(0,attack>opponent.strength+3?'Your attack has the edge. Make it count.':'A close contest. Partnerships could make the difference.');for(let minute=1;minute<=90;minute++)play(minute);
 let pens=null;if(us===them){emit(90,'Level after 90. Extra time.');for(let minute=91;minute<=120;minute++)play(minute);if(us===them){pens=[0,0];const chance=Math.max(.6,Math.min(.88,.76+(attack-opponent.strength)*.003));const awayChance=Math.max(.6,Math.min(.88,.76+(opponent.strength-ev.per[0].value)*.003));let n=0;do{n++;const a=random()<chance,b=random()<awayChance;pens[0]+=+a;pens[1]+=+b;emit(120,'Penalty '+n+': '+(a?'scored':'missed')+' / '+(b?'scored':'missed')+' · '+pens.join('–'));if(n<5&&Math.abs(pens[0]-pens[1])>5-n)break}while((n<5||pens[0]===pens[1])&&n<30);if(pens[0]===pens[1])pens[random()<.5?0:1]++}}
 const win=pens?pens[0]>pens[1]:us>them;emit(pens||events.at(-1).minute>90?120:90,win?'Victory. Your gauntlet continues.':'The final whistle. A run to build on.',win?'goal':'against');
 return {us,them,pens,win,events,scorers,comeback:win&&twoDown,hat:win&&scorers.some(n=>scorers.filter(x=>x===n).length>=3),cult:win&&!pens&&scorers.length>them&&PLAYERS.some(p=>p.name===scorers[them]&&p.rating<75)};
}
