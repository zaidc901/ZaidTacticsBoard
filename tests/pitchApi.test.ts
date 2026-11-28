import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedPath, proxyPitchApi } from '../server/pitchapi-proxy.mjs';
import worker from '../server/pitchapi-proxy.mjs';
import { PitchApiClient } from '../src/utils/pitchApi';
const fakeKey='pk_test_this_is_an_invalid_test_fixture';
const request=(path='/v1/leagues',origin='https://zaidtacticsboard.com',key=fakeKey)=>new Request('https://relay.example/api/pitchapi',{method:'POST',headers:{Origin:origin,'X-PitchAPI-Key':key},body:JSON.stringify({path})});
test('relay restricts origins, keys and exact provider paths',async()=>{
 for(const path of ['https://evil.example','/v1/leagues/../account','/v1/matches/m_ABC123/players?key=x','/v1/leagues/l_ABC123/matches?season=2026%2F2027&url=evil'])assert.equal(allowedPath(path),false);
 assert.equal(allowedPath('/v1/leagues/l_ABC123/matches?season=2026%2F2027'),true);
 const noNetwork=()=>{throw new Error('must not call upstream');};
 assert.equal((await proxyPitchApi(request(undefined,'https://evil.example'),{},noNetwork)).status,403);
 assert.equal((await proxyPitchApi(request(undefined,undefined,'bad'),{},noNetwork)).status,401);
 assert.equal((await proxyPitchApi(request('/v1/accounts'),{},noNetwork)).status,400);
});
test('relay forwards credentials only to fixed PitchAPI host, prevents redirects and does not cache',async()=>{
 let target='',headers:any;
 const response=await proxyPitchApi(request(),{},async(url:string,options:any)=>{target=url;headers=options.headers;assert.equal(options.redirect,'manual');return Response.json({data:{leagues:[]},ignored:'metadata'});});
 assert.equal(target,'https://api.pitchapi.dev/v1/leagues');assert.equal(headers['X-API-KEY'],fakeKey);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(response.headers.get('access-control-allow-origin'),'https://zaidtacticsboard.com');assert.deepEqual(await response.json(),{data:{leagues:[]}});
});
test('relay rejects redirects without forwarding credentials to another host',async()=>{
 for(const status of [301,302,303,307,308]) {
  let calls=0;
  const response=await proxyPitchApi(request(),{},async(url:string,options:any)=>{calls++;assert.equal(url,'https://api.pitchapi.dev/v1/leagues');assert.equal(options.redirect,'manual');return new Response(null,{status,headers:{Location:'https://other.example/collect'}});});
  assert.equal(calls,1);assert.equal(response.status,502);assert.equal(response.headers.get('location'),null);assert.equal((await response.json()).error.code,'UPSTREAM_REDIRECT_BLOCKED');
 }
});
test('relay sanitizes upstream errors and preserves recognized missing-data codes',async()=>{
 const response=await proxyPitchApi(request(),{},async()=>Response.json({error:{message:fakeKey,code:'ANALYTICS_UNAVAILABLE'}},{status:404}));
 const text=await response.text();assert.ok(!text.includes(fakeKey));assert.ok(text.includes('ANALYTICS_UNAVAILABLE'));
});
test('worker fetch accepts the Cloudflare execution context without treating it as a fetch function',async(t)=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({data:{leagues:[]}}));
 const response=await worker.fetch(request(),{}, {waitUntil(){}});assert.equal(response.status,200);
});
test('client uses private request header, no credentials or persistent storage, caches and disconnects',async(t)=>{
 let calls=0;t.mock.method(globalThis,'fetch',async(_url,options:any)=>{calls++;assert.equal(options.headers['X-PitchAPI-Key'],fakeKey);assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.ok(!options.body.includes(fakeKey));return Response.json({data:{leagues:[{id:'l_ABC123',name:'Premier League',country_code:'ENG',seasons:['2026/2027']}]}});});
 const client=new PitchApiClient(fakeKey);assert.equal((await client.premierLeague()).id,'l_ABC123');await client.premierLeague();assert.equal(calls,1);assert.ok(!JSON.stringify(client).includes(fakeKey));client.disconnect();await assert.rejects(client.premierLeague(),/Connect/);
});
test('client distinguishes missing advanced analytics from account, network and rate-limit failures',async(t)=>{
 const fixture={id:'m_ABC123',date:'2026-01-01',status:'finished',home_team:{id:'t_home',name:'Home'},away_team:{id:'t_away',name:'Away'}};
 let unavailable=true;
 t.mock.method(globalThis,'fetch',async(_url,options:any)=>{
  const {path}=JSON.parse(options.body);
  if(path.includes('/leagues/'))return Response.json({data:{matches:[fixture,{...fixture}, {...fixture,id:'m_DEF456',status:'scheduled'}]}});
  if(path.endsWith('/advanced/players'))return Response.json({error:{code:unavailable?'ANALYTICS_UNAVAILABLE':'RATE_LIMIT_EXCEEDED',message:'Unavailable'}},{status:unavailable?404:429});
  if(path.endsWith('/lineups'))return Response.json({data:{}});
  return Response.json({data:[{player:{id:'p_one',name:'One'},team_id:'t_home',stats:[{stats:{m:{key:'minutes_played',stat:{value:90}},x:{key:'expected_goals',stat:{value:0}}}}]}]});
 });
 const league={id:'l_ABC123',name:'Premier League',country_code:'ENG',seasons:['2026/2027']};
 const result=await new PitchApiClient(fakeKey).importSeason(league,'2026/2027',0,()=>{},new AbortController().signal);
 assert.equal(result.matches,1);assert.equal(result.players[0].metrics.xg,0);assert.equal(result.players[0].metrics.progressivePasses,null);
 unavailable=false;await assert.rejects(new PitchApiClient(fakeKey).importSeason(league,'2026/2027',0,()=>{},new AbortController().signal),/Unavailable/);
});
test('relay allows Match Centre endpoints and any league/season shape, and nothing looser',()=>{
 for(const path of ['/v1/matches/m_ABC123/momentum','/v1/matches/m_ABC123/advanced/network','/v1/matches/m_ABC123/shots','/v1/leagues/l_XYZ789/matches?season=2026','/v1/leagues/l_XYZ789/matches?season=2021%2F2022','/v1/leagues/l_XYZ789/matches?season=2025-2026'])assert.equal(allowedPath(path),true,path);
 for(const path of ['/v1/matches/m_ABC123/momentum?x=1','/v1/matches/m_ABC123/advanced/network/../../account','/v1/matches/m_ABC123/advanced','/v1/matches/m_ABC12/momentum','/v1/matches/m_ABC123/momentum/','/v1/leagues/l_XYZ789/matches?season=2026%2F','/v1/leagues/l_XYZ789/matches?season=2026%2F2027%26key%3Dx','/v1/leagues/l_XYZ789/matches?season=26','/v1/leagues/l_XYZ789','/v1/leagues/l_XYZ789/matches?season=2026&limit=1000',' /v1/leagues','/v1/leagues/'])assert.equal(allowedPath(path),false,path);
});
test('client lists every covered league with Premier League first and loads a match bundle tolerating missing analytics',async(t)=>{
 const paths:string[]=[];
 t.mock.method(globalThis,'fetch',async(_url,options:any)=>{
  const {path}=JSON.parse(options.body);paths.push(path);
  if(path==='/v1/leagues')return Response.json({data:{leagues:[{id:'l_SPA001',name:'LaLiga',country_code:'ESP',seasons:['2025/2026']},{id:'l_ENG001',name:'Premier League',country_code:'ENG',seasons:['2026/2027']},{id:'l_BAD001',name:'Empty',country_code:'XXX',seasons:[]},{id:'l_GER001',name:'Bundesliga',country_code:'GER',seasons:['2025/2026']}]}});
  if(path.endsWith('/momentum'))return Response.json({error:{code:'ANALYTICS_UNAVAILABLE',message:'n/a'}},{status:404});
  if(path.endsWith('/advanced/network'))return Response.json({error:{code:'RESOURCE_NOT_FOUND',message:'n/a'}},{status:404});
  return Response.json({data:{ok:path}});
 });
 const client=new PitchApiClient(fakeKey);
 assert.deepEqual((await client.leagues()).map(l=>l.name),['Premier League','LaLiga','Bundesliga']);
 const bundle=await client.matchBundle({id:'m_ABC123',date:'2026-01-01',status:'finished',home_team:{id:'t_h',name:'H'},away_team:{id:'t_a',name:'A'},score_home:1,score_away:0});
 assert.equal(bundle.momentum,null);assert.deepEqual(bundle.warnings,[]);assert.equal(bundle.network,null);assert.deepEqual(bundle.shots,{ok:'/v1/matches/m_ABC123/shots'});assert.equal(bundle.match.score_home,1);
 for(const p of paths)assert.equal(allowedPath(p),true,p);
 await assert.rejects(client.matchBundle({id:'../x',date:'',status:'',home_team:{id:'',name:''},away_team:{id:'',name:''}}),/Unknown match/);
});
