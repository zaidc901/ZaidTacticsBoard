const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {parseHTML}=require(process.env.TEST_DOM_PATH||'linkedom');
const path=require('node:path');
const root=fs.existsSync(path.resolve(__dirname,'../../public/stretfordgauntlet/index.html'))?path.resolve(__dirname,'../../public/stretfordgauntlet'):path.resolve(__dirname,'..');
function harness(store={}){
 const {document,window}=parseHTML(fs.readFileSync(root+'/index.html','utf8'));
 window.scrollTo=()=>{};window.matchMedia=()=>({matches:true});
 const context=vm.createContext({document,window,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v},setTimeout:()=>0,setInterval:()=>1,clearInterval:()=>{},console,Date,Math,navigator:{},File:class{}});
 const canvas=document.querySelector('canvas');canvas.getContext=()=>new Proxy({},{get:()=>()=>{},set:()=>true});canvas.toDataURL=()=> 'data:image/png;base64,test';
 for(const file of ['data.js','match-engine.js','game.js'])vm.runInContext(fs.readFileSync(root+'/'+file,'utf8'),context,{filename:file});
 return {document,store,run:s=>vm.runInContext(s,context),click:id=>document.getElementById(id).onclick()};
}
function start(h,eras=['2000s'],formation='4-3-3'){
 h.run(`currentSetup=()=>({eras:${JSON.stringify(eras)},formation:${JSON.stringify(formation)},hardcore:false});start(false);G.managerPick=G.managerOffers[0]`);h.click('mgr-go');
}
function draft(h){
 for(let spin=0;spin<14&&h.run('G.phase')==='s-draft';spin++){
  h.run(`{let best=null;for(const id of G.offers)for(let i=0;i<11;i++){if(G.team[i]&&G.team.some(x=>!x))continue;const score=player(id).rating-fit(player(id),FORMATIONS[G.formation][i][0])+(G.team[i]?-player(G.team[i]).rating+fit(player(G.team[i]),FORMATIONS[G.formation][i][0]):100);if(!best||score>best.score)best={id,i,score}}G.picked=best.id;if(G.team[best.i])G.confirmSlot=best.i;slotClick(best.i,'pitch')}`);
 }
 assert.equal(h.run('G.phase'),'s-wild');assert.equal(h.run('G.team.filter(Boolean).length'),11);
}
test('all 63 era/formation combinations reach wildcard without duplicate players or ineligible offers',()=>{
 const data=harness(),eras=data.run('[...ERAS]'),forms=data.run('Object.keys(FORMATIONS)');
 for(const era of eras)for(const form of forms){const h=harness();start(h,[era],form);for(let i=0;i<14&&h.run('G.phase')==='s-draft';i++){assert.ok(h.run('G.offers.every(id=>G.eras.includes(player(id).era))'));h.run(`{let best=null;for(const id of G.offers)for(let i=0;i<11;i++){if(G.team[i]&&G.team.some(x=>!x))continue;const score=player(id).rating-fit(player(id),FORMATIONS[G.formation][i][0])+(G.team[i]?-player(G.team[i]).rating:100);if(!best||score>best.score)best={id,i,score}}G.picked=best.id;G.confirmSlot=best.i;slotClick(best.i,'pitch')}`)}assert.equal(h.run('G.phase'),'s-wild',era+' '+form);assert.equal(h.run('new Set(G.team).size'),11);assert.ok(h.run('G.wildOffers.every(id=>player(id).rating>=88&&!G.team.includes(id))'));}
});
test('base card ratings, placement previews, undo and home/resume preserve the draft',()=>{
 const h=harness();start(h);assert.ok(h.run('G.offers.every(id=>sticker(player(id)).includes(`>${player(id).rating}</span>`))'));
 const before=h.run('JSON.stringify(G.offers)');h.run('G.picked=G.offers[0];renderDraft()');assert.equal(h.document.querySelectorAll('#pitch .placement-preview').length,11);
 h.run("slotClick(0,'pitch')");assert.equal(h.run('G.spin'),2);h.click('undo-pick');assert.equal(h.run('G.spin'),1);assert.equal(h.run('JSON.stringify(G.offers)'),before);
 h.click('game-home');assert.equal(h.run('checkpoint.phase'),'s-draft');assert.ok(h.document.querySelector('#resume').classList.contains('on'));h.click('resume-go');assert.equal(h.run('G.phase'),'s-draft');
});
test('wildcard selection toggles, cancels, replaces and undoes',()=>{
 const h=harness();start(h);draft(h);const team=h.run('JSON.stringify(G.team)');
 h.document.querySelector('#wild-offers .sticker').onclick();assert.ok(h.run('G.wildPick'));h.click('wild-cancel');assert.equal(h.run('G.wildPick'),null);
 h.document.querySelector('#wild-offers .sticker').onclick();h.run("slotClick(9,'wild-pitch')");assert.ok(h.run('G.wildUsed'));h.click('wild-undo');assert.equal(h.run('JSON.stringify(G.team)'),team);
});
test('match is saved before playback, cannot reshape, survives reload, finishes once and exports a final XI',()=>{
 const h=harness();start(h);draft(h);h.click('wild-go');h.run('kickoff()');const pending=h.run('JSON.stringify(G.pendingMatch)');h.click('reshape');assert.equal(h.run('G.reshapeTeam'),undefined);
 const resumed=harness(h.store);resumed.click('resume-go');resumed.run('kickoff()');assert.equal(resumed.run('JSON.stringify(G.pendingMatch)'),pending);resumed.run('finishSimulation();finishSimulation()');assert.equal(resumed.run('G.results.length'),1);
 resumed.run('finishRun()');assert.equal(resumed.run('records[0].lineup.length'),11);assert.equal(resumed.run('checkpoint'),null);assert.ok(resumed.document.querySelector('#r-text').value.includes('https://zaidtacticsboard.com/stretfordgauntlet/'));
});
test('victory rewards persist, can be claimed once, and all ten rounds complete',()=>{
 const h=harness();start(h);draft(h);h.click('wild-go');
 for(let i=0;i<10;i++){h.run(`G.pendingMatch={us:2,them:0,pens:null,win:true,events:[],scorers:[],comeback:false,hat:false,cult:false};simulation={...G.pendingMatch,index:0};finishSimulation()`);assert.equal(h.run('G.results.length'),i+1);if(i<9){const offers=h.run('JSON.stringify(G.perkOffers)');h.run('renderAfterMatch()');assert.equal(h.run('JSON.stringify(G.perkOffers)'),offers);h.document.querySelector('[data-perk]').onclick();assert.equal(h.run('G.level'),i+1)}}h.click('continue');assert.equal(h.run('records[0].wins'),10);assert.equal(h.run('records[0].perks.length'),9);
});
test('chemistry and placement have meaningful bounded effects',()=>{
 const h=harness();start(h);draft(h);assert.ok(h.run('evaluate().per.every(p=>p.value>=20&&p.value<=94)'));
 assert.equal(h.run("fit(player(G.team.find(id=>player(id).pos[0]!=='GK')),'GK')"),50);
 assert.ok(h.run("chemistryLink(PLAYERS.find(p=>p.name==='Andy Cole'),PLAYERS.find(p=>p.name==='Dwight Yorke'))>chemistryLink(PLAYERS.find(p=>p.name==='Andy Cole'),PLAYERS.find(p=>p.name==='Kobbie Mainoo'))"));
});
test('seeded match engine resolves extra time and shootouts with higher strength winning more often',()=>{
 const h=harness();start(h);draft(h);const stats=h.run(`(()=>{const ev=evaluate(),op={...OPPONENTS[0],trait:'none',strength:80},counts=[0,0];let penalties=0;for(let side=0;side<2;side++)for(let i=0;i<1500;i++){const rating=side?90:70,e={...ev,shape:0,chem:80,per:ev.per.map(p=>({...p,value:rating}))};const r=simulateUnitedMatch(e,G.team,G.formation,null,op,seedRandom('test-'+i));counts[side]+=r.win;if(r.pens){penalties++;if(r.pens[0]===r.pens[1])throw Error('drawn shootout')}if(r.events.at(-1).minute<90)throw Error('early finish')}return {counts,penalties}})()`);assert.ok(stats.counts[1]>stats.counts[0]+500);assert.ok(stats.penalties>20);console.log('Match balance: 70-rated / 90-rated wins out of 1500',stats);
});
test('daily wildcard and match outcome are stable across a reload',()=>{
 const h=harness();h.run('start(true);G.managerPick=G.managerOffers[0]');h.click('mgr-go');draft(h);const checkpoint=h.store;h.click('wild-go');h.run('kickoff()');const first=h.run('JSON.stringify(G.pendingMatch)');const resumed=harness(checkpoint);resumed.click('resume-go');resumed.run('kickoff()');assert.equal(resumed.run('JSON.stringify(G.pendingMatch)'),first);
});

test('same-year arrivals do not receive phantom teammate or manager links',()=>{const h=harness();assert.equal(h.run("chemistryLink(PLAYERS.find(p=>p.name==='Rio Ferdinand'),PLAYERS.find(p=>p.name==='Ángel Di María'))"),0);assert.equal(h.run("playedUnder(PLAYERS.find(p=>p.name==='Rio Ferdinand'),manager('Louis van Gaal'))"),false)});

test('undoing and replaying the same pick does not reroll the next offers',()=>{const h=harness();start(h);h.run("G.picked=G.offers[0];slotClick(0,'pitch')");const next=h.run('JSON.stringify(G.offers)');h.click('undo-pick');h.run("G.picked=G.offers[0];slotClick(0,'pitch')");assert.equal(h.run('JSON.stringify(G.offers)'),next)});
test('cult heroes, cursed cards, duds and opponent quirks behave as described',()=>{
 const h=harness();
 assert.equal(h.run("fit(PLAYERS.find(p=>p.name==='Phil Jones'),'ST')"),0);
 assert.equal(h.run("fit(PLAYERS.find(p=>p.name==='Phil Jones'),'GK')"),50);
 assert.ok(h.run("PLAYERS.filter(p=>p.rating<65).length>=25"));
 assert.ok(h.run("PLAYERS.every(p=>p.rating>=50&&p.rating<=94)"));
 assert.ok(h.run("Object.keys(CULT).every(n=>PLAYERS.some(p=>p.name===n))&&Object.keys(CURSE_EFFECTS).every(n=>PLAYERS.some(p=>p.name===n))"));
 assert.ok(h.run("OPPONENTS.every(o=>o.desc&&o.desc.length>20)&&new Set(OPPONENTS.map(o=>o.trait)).size===10"));
 start(h);draft(h);
 const r=h.run(`(()=>{const ev=evaluate(),o=OPPONENTS.find(x=>x.trait==='Camp Nou finish');let stoppage=0,flashes=0;for(let i=0;i<400;i++){const m=simulateUnitedMatch({...ev,per:ev.per.map(p=>({...p,value:92}))},G.team,G.formation,null,o,seedRandom('cn-'+i));if(m.events.some(e=>/three added minutes/.test(e.text)))stoppage++}return stoppage})()`);
 assert.ok(r>50,'Camp Nou finish adds stoppage time when they trail: '+r);
});
