import type { Heatmap, PitchLeague, PitchMatch, StatsDataset } from '../types/stats';
import { aggregatePlayers, matchPlayers, type MatchPlayer } from './statsData';

export class PitchApiClient {
  #key:string;
  #cache=new Map<string,unknown>();
  #controller=new AbortController();
  constructor(key:string) { this.#key=key.trim(); }
  disconnect(){this.#controller.abort();this.#key='';this.#cache.clear();}
  async request<T>(path:string, signal?:AbortSignal):Promise<T> {
    if(!this.#key)throw new Error('Connect your PitchAPI key first.');
    if(this.#cache.has(path))return this.#cache.get(path) as T;
    const endpoint=(import.meta as ImportMeta & {env?:Record<string,string>}).env?.VITE_PITCHAPI_PROXY_URL||'/api/pitchapi';
    const signals=[this.#controller.signal,AbortSignal.timeout(35000),...(signal?[signal]:[])];
    let response:Response;
    try {response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-PitchAPI-Key':this.#key},body:JSON.stringify({path}),signal:AbortSignal.any(signals),cache:'no-store',credentials:'omit'});} catch(error) {
      if(signal?.aborted || this.#controller.signal.aborted)throw new DOMException('Import cancelled.','AbortError');
      throw new Error('Could not connect to the data service. Check your connection and try again.');
    }
    let payload;
    try {payload=await response.json();}catch{throw new Error('The PitchAPI relay is not configured on this host yet. CSV import and the demo still work.');}
    if(!response.ok || payload.error) {
      const error=new Error(payload.error?.message||'PitchAPI could not complete the request.') as Error & {code?:string};
      error.code=payload.error?.code;throw error;
    }
    if(!Object.hasOwn(payload,'data'))throw new Error('Unexpected response from the data service.');
    this.#cache.set(path,payload.data);return payload.data;
  }
  /** Every league this key covers, with seasons, Premier League first then by country and name. */
  async leagues(signal?:AbortSignal):Promise<PitchLeague[]> {
    const data=await this.request<{leagues:PitchLeague[]}>('/v1/leagues',signal);
    if(!Array.isArray(data?.leagues))throw new Error('Unexpected league-list format.');
    const valid=data.leagues.filter(l=>l&&typeof l.id==='string'&&typeof l.name==='string'&&Array.isArray(l.seasons)&&l.seasons.length>0);
    const isPl=(l:PitchLeague)=>l.name==='Premier League'&&l.country_code==='ENG';
    return [...valid].sort((a,b)=>Number(isPl(b))-Number(isPl(a))||String(a.country_code??'').localeCompare(String(b.country_code??''))||a.name.localeCompare(b.name));
  }
  async premierLeague(signal?:AbortSignal) {
    const data=await this.request<{leagues:PitchLeague[]}>('/v1/leagues',signal);
    const league=data.leagues?.find(l=>l.name==='Premier League' && l.country_code==='ENG');
    if(!league || !Array.isArray(league.seasons))throw new Error('Premier League coverage was not found for this key.');
    return league;
  }
  async importSeason(league:PitchLeague,season:string,limit:number,onProgress:(done:number,total:number)=>void,signal:AbortSignal):Promise<StatsDataset> {
    if(!league.seasons.includes(season))throw new Error('Choose an available season.');
    const data=await this.request<{matches:PitchMatch[]}>(`/v1/leagues/${league.id}/matches?season=${encodeURIComponent(season)}`,signal);
    if(!Array.isArray(data.matches))throw new Error('Unexpected match-list format.');
    const all=[...new Map(data.matches.filter(m=>m.status==='finished').map(m=>[m.id,m])).values()].sort((a,b)=>a.date.localeCompare(b.date));
    const matches=limit>0?all.slice(-limit):all;
    if(!matches.length)throw new Error('There are no completed matches for this season yet.');
    const players=aggregatePlayers(await this.#matchRows(matches,onProgress,signal));
    if(!players.length)throw new Error('No players with recorded minutes were returned. Your previous data has been kept.');
    return {version:1,source:'PitchAPI',season,updatedAt:new Date().toISOString(),matches:matches.length,players,matchList:matches};
  }
  /** Per-player rows for each match, three matches at a time. */
  async #matchRows(matches:PitchMatch[],onProgress:(done:number,total:number)=>void,signal:AbortSignal):Promise<MatchPlayer[][]> {
    const rows:MatchPlayer[][]=new Array(matches.length);let next=0,done=0;
    onProgress(0,matches.length);
    const optional=async(path:string)=>{try{return await this.request(path,signal);}catch(e){if((e as Error & {code?:string}).code==='ANALYTICS_UNAVAILABLE')return null;throw e;}};
    await Promise.all(Array.from({length:Math.min(3,matches.length)},async()=>{
      while(next<matches.length){
        if(signal.aborted)throw new DOMException('Import cancelled.','AbortError');
        const index=next++,match=matches[index];
        const basic=await this.request(`/v1/matches/${match.id}/players`,signal);
        const advanced=await optional(`/v1/matches/${match.id}/advanced/players`);
        const lineups=await this.request(`/v1/matches/${match.id}/lineups`,signal);
        const shots=await this.request(`/v1/matches/${match.id}/shots`,signal);
        rows[index]=matchPlayers(match,basic,advanced,lineups,shots);onProgress(++done,matches.length);
      }
    }));
    return rows;
  }
  /** Finished matches in one league season, oldest first. */
  async seasonMatches(leagueId:string,season:string,signal?:AbortSignal):Promise<PitchMatch[]> {
    const data=await this.request<{matches:PitchMatch[]}>(`/v1/leagues/${leagueId}/matches?season=${encodeURIComponent(season)}`,signal);
    if(!Array.isArray(data?.matches))throw new Error('Unexpected match-list format.');
    return [...new Map(data.matches.filter(m=>m.status==='finished').map(m=>[m.id,m])).values()].sort((a,b)=>a.date.localeCompare(b.date));
  }
  /** One club's season: only that club's matches are fetched (about 4 requests per match), and only its players are kept. */
  async importTeamSeason(leagueId:string,season:string,teamId:string,label:string,onProgress:(done:number,total:number)=>void,signal:AbortSignal):Promise<StatsDataset> {
    const matches=(await this.seasonMatches(leagueId,season,signal)).filter(m=>m.home_team.id===teamId||m.away_team.id===teamId);
    if(!matches.length)throw new Error('This club has no completed matches in that season yet.');
    const players=aggregatePlayers(await this.#matchRows(matches,onProgress,signal)).filter(p=>p.teamId===teamId||p.club.split(' / ').some(c=>matches.some(m=>(m.home_team.id===teamId?m.home_team.name:m.away_team.name)===c)));
    if(!players.length)throw new Error('No players with recorded minutes were returned for this club.');
    return {version:1,source:'PitchAPI',season,updatedAt:new Date().toISOString(),matches:matches.length,players,label};
  }
  /** Raw Match Centre bundle for one match. Sections the provider has no analytics for come back as null. */
  async matchBundle(match:PitchMatch,signal?:AbortSignal) {
    if(!/^m_[a-zA-Z0-9]{6}$/.test(match.id))throw new Error('Unknown match.');
    const optional=async(path:string)=>{try{return await this.request<unknown>(path,signal);}catch(e){const code=(e as Error & {code?:string}).code;if(code==='ANALYTICS_UNAVAILABLE'||code==='RESOURCE_NOT_FOUND')return null;throw e;}};
    const base=`/v1/matches/${match.id}`;
    // Sequential: at most one request in flight per match keeps visitors well inside their per-minute limit.
    const warnings:string[]=[];
    // Shots and lineups are the core: their errors (bad key, quota) surface. Momentum and the network are
    // extras: a failure there (e.g. a 429 mid-match) leaves the rest of the page usable.
    const extra=async(path:string,label:string)=>{try{return await optional(path);}catch(e){if((e as Error).name==='AbortError'||signal?.aborted)throw e;warnings.push(`${label}: ${(e as Error).message}`);return null;}};
    const shots=await optional(`${base}/shots`),lineups=await optional(`${base}/lineups`),momentum=await extra(`${base}/momentum`,'Momentum'),network=await extra(`${base}/advanced/network`,'Pass network');
    return {warnings,match:{id:match.id,date:match.date,time_utc:match.time_utc,home_team:match.home_team,away_team:match.away_team,score_home:match.score_home??null,score_away:match.score_away??null},shots,momentum,network,lineups};
  }
  heatmap(matchId:string,signal:AbortSignal){return this.request<Heatmap>(`/v1/matches/${matchId}/heatmaps`,signal);}
}
