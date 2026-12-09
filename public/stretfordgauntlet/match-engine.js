// Match results are generated once and persisted before their animation begins.
// Opponent traits and cult-hero quirks are applied here so every match plays differently.
function traitAdjusted(ev,formation,opponent){
 const slots=FORMATIONS[formation];
 if(opponent.trait!=='Law of the land')return ev;
 return {...ev,per:ev.per.map((s,i)=>s&&slots[i][0]==='CB'&&s.chem<50?{...s,value:Math.max(20,s.value-5),lawed:true}:s)};
}
function simulateUnitedMatch(ev,team,formation,managerName,opponent,random=Math.random){
 const slots=FORMATIONS[formation],m=MANAGERS.find(x=>x.name===managerName),trait=opponent.trait;
 ev=traitAdjusted(ev,formation,opponent);
 const squad=team.map(id=>PLAYERS.find(p=>p.id===id));
 const cult=squad.map(p=>(typeof CULT!=='undefined'&&CULT[p?.name])||null);
 const weights={GK:[0,trait==='Keeper test'?2.6:1.3],CB:[.1,1.2],RB:[.25,.9],LB:[.25,.9],DM:[.4,.9],CM:[.7,.5],AM:[1,.15],RM:[.9,.4],LM:[.9,.4],RW:[1,.1],LW:[1,.1],ST:[1.2,.05]};
 const line=side=>{let sum=0,n=0;slots.forEach((s,i)=>{let w=weights[s[0]][side];sum+=(ev.per[i]?.value||40)*w;n+=w});return sum/n};
 const rate=gap=>1.05/90*Math.exp(gap>0?.075*12*Math.tanh(gap/12):.075*gap);
 const attack=line(0),defence=line(1),press=cult.reduce((n,c)=>n*(c?.press||1),1);
 let us=0,them=0,twoDown=false;const events=[],scorers=[],ourGoals=[];
 const emit=(minute,text,kind='',label=null)=>events.push({minute,text,kind,score:[us,them],...(label?{label}:{})});
 const scorer=minute=>{const ws={GK:0,CB:.4,RB:.5,LB:.5,DM:.7,CM:1.6,AM:3,RM:2,LM:2,RW:3.5,LW:3.5,ST:6};const bag=squad.map((p,i)=>{const c=cult[i];let w=Math.min(ws[slots[i][0]],Math.max(...p.pos.map(pos=>ws[pos])))*(ev.per[i].value/80);if(c?.late&&minute>=80)w*=c.late;if(c?.level&&us===them)w*=c.level;if(c?.poacher)w*=c.poacher;return {p,w}});let roll=random()*bag.reduce((n,x)=>n+x.w,0);return (bag.find(x=>(roll-=x.w)<=0)||bag.at(-1)).p};
 const play=(minute,label=null,surge=1)=>{
  let ph=rate(attack-opponent.strength),pa=rate(opponent.strength-defence)*press*surge;
  if(!squad[0].pos.includes('GK'))pa=Math.max(pa*4,3.6/90);
  if(m?.late&&minute>=75)ph*=1.35;if(m?.counter&&them>us)ph*=1.25;
  if(trait==='Transition chaos'){ph*=1.35;pa*=1.35}
  if(trait==='All-out attack'){pa*=1.15;ph*=1.1}
  if(trait==='Keeper swap')ph*=minute<=45?1.15:.85;
  if(trait==='Fergie time'&&minute>=85&&them<=us)pa*=2;
  if(trait==='Fearless youth'&&them>us){pa*=1.2;ph*=1.15}
  if(trait==='Extra-time kings'&&minute>90)pa*=1.4;
  if(trait==='Moscow rain'){ph*=.75;pa*=.75}
  const stamp=label||minute;
  if(random()<ph){us++;const p=scorer(minute);scorers.push(p.name);ourGoals.push(minute);const c=CULT[p.name];emit(minute,p.name+(c&&!c.flavour&&minute>=80&&c.late?' — who else? — finds the net!':' finds the net!'),'goal',label)}
  else if(random()<pa){them++;const name=opponent.key[Math.floor(random()*opponent.key.length)];emit(minute,name+' scores for '+opponent.name+'.','against',label)}
  else if(!label&&minute%15===0)emit(minute,minute===45?'Half-time. '+(us===them?'All to play for.':us>them?'Keep the momentum.':'There is still time.')+(trait==='Keeper swap'?' Their keeper is changed at the break.':''):'Both sides searching for an opening.');
  twoDown ||= them-us>=2;
 };
 emit(0,(attack>opponent.strength+3?'Your attack has the edge. Make it count.':'A close contest. Partnerships could make the difference.')+' Watch for: '+trait+'.');
 for(let minute=1;minute<=90;minute++)play(minute);
 if(trait==='Camp Nou finish'&&them<us){emit(90,'The board goes up: three added minutes. They throw everyone forward.','', '90′');for(let k=1;k<=3;k++)play(90,'90+'+k+'′',3)}
 let pens=null;if(us===them){emit(90,'Level after 90. Extra time.');for(let minute=91;minute<=120;minute++)play(minute);if(us===them){pens=[0,0];const rain=trait==='Moscow rain'?.12:0,culkin=squad[0]&&cult[0]?.shootout||0;const chance=Math.max(.5,Math.min(.88,.76+(attack-opponent.strength)*.003-rain));const awayChance=Math.max(.5,Math.min(.88,.76+(opponent.strength-ev.per[0].value)*.003-culkin));let n=0;do{n++;const a=random()<chance,b=random()<awayChance;pens[0]+=+a;pens[1]+=+b;emit(120,'Penalty '+n+': '+(a?'scored':'missed')+' / '+(b?'scored':'missed')+' · '+pens.join('–'));if(n<5&&Math.abs(pens[0]-pens[1])>5-n)break}while((n<5||pens[0]===pens[1])&&n<30);if(pens[0]===pens[1])pens[random()<.5?0:1]++}}
 const win=pens?pens[0]>pens[1]:us>them;emit(pens||events.at(-1).minute>90?120:90,win?'Victory. Your gauntlet continues.':'The final whistle. A run to build on.',win?'goal':'against');
 const winner=win&&!pens&&scorers.length>them?{name:scorers[them],minute:ourGoals[them]}:null;
 return {us,them,pens,win,events,scorers,comeback:win&&twoDown,hat:win&&scorers.some(n=>scorers.filter(x=>x===n).length>=3),cult:!!winner&&PLAYERS.some(p=>p.name===winner.name&&p.rating<70),fergie:!!winner&&winner.minute>=88,djemba:scorers.includes('Eric Djemba-Djemba')};
}
