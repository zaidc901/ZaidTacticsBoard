import { useEffect, useMemo, useRef, useState } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { ArrowDown, ArrowDownUp, ArrowLeft, ArrowRight, BarChart3, Check, ChevronLeft, ChevronRight, Database, Download, Home, Palette, Pencil, Plus, UserRound, Moon, RotateCcw, Search, Settings2, SlidersHorizontal, Sparkles, Sun, X, TrendingUp, Circle } from 'lucide-react';
import { useStudioPreferences } from '../../hooks/useStudioPreferences';
import { addComparisons, availableAxes } from '../../utils/personalStats';
import type { SavedStatsView } from '../../utils/studioPreferences';
import { OwnDataDialog } from './OwnDataDialog';
import { SavedViews } from './SavedViews';
import { useStudioTheme } from '../../hooks/useStudioTheme';
import type { MetricKey, PitchLeague, PlayerStats, StatsDataset } from '../../types/stats';
import { statsDemo } from '../../data/statsDemo';
import { METRICS, METRIC_BY_KEY, PRESETS, ROLE_COLORS, formatStat, metricLabel, metricValue, sortPlayers } from '../../utils/statsMetrics';
import { PitchApiClient } from '../../utils/pitchApi';
import { usePitchSession } from '../../store/pitchSession';
import { exportCsv } from '../../utils/statsData';
import { downloadFile, exportChart } from '../../utils/statsExport';
import { ScatterPlot, type CustomSplit } from './ScatterPlot';
import { quadrantNames, QUADRANTS, SPLIT_LABELS, type DotColorMode, type SplitMode } from '../../utils/statsQuadrants';
import { PlayerSpotlight } from './PlayerSpotlight';
import { DataSourceDialog } from './DataSourceDialog';
import { HeatmapDialog } from './HeatmapDialog';
import { PlayerProfileDialog } from './PlayerProfileDialog';
import { loadSnapshot, loadSnapshotIndex, snapshotLabel, type SnapshotIndex } from '../../utils/statsSnapshot';
import { CommandPalette } from './CommandPalette';
import { GuessThePlayer } from './GuessThePlayer';
import { MatchDetail, MatchList, seasonSlug } from './MatchCentre';
import { parseMatchesIndex, type MatchSummary } from '../../utils/matchCentre';
import './stats.css';
import './matchCentre.css';

type StatsView={view:'explorer'}|{view:'matches'}|{view:'match';id:string}|{view:'daily'};
/** `#stats`, `#stats/matches`, `#stats/match/<id>` and `#stats/daily`. */
export function viewFromHash(hash:string):StatsView {
  const parts=hash.replace(/^#/,'').split('/');
  if(parts[0]!=='stats')return {view:'explorer'};
  if(parts[1]==='matches')return {view:'matches'};
  if(parts[1]==='match'&&/^[A-Za-z0-9_-]{1,40}$/.test(parts[2]??''))return {view:'match',id:parts[2]};
  if(parts[1]==='daily')return {view:'daily'};
  return {view:'explorer'};
}
/** `#stats/player/<id>` (linked from the tactics board's hover cards) opens the explorer on that player. */
export function playerFromHash(hash:string):string|null {
  const parts=hash.replace(/^#/,'').split('/');
  if(parts[0]!=='stats'||parts[1]!=='player'||!parts[2])return null;
  let id:string;try{id=decodeURIComponent(parts[2]);}catch{return null;}
  return /^[A-Za-z0-9_-]{1,60}$/.test(id)?id:null;
}
const hashFor=(v:StatsView)=>v.view==='explorer'?'#stats':v.view==='match'?`#stats/match/${v.id}`:`#stats/${v.view}`;

const groups=[...new Set(METRICS.map(m=>m.group))];
function MetricSelect({label,value,onChange}:{label:string;value:MetricKey;onChange:(key:MetricKey)=>void}) {
  return <label className="stats-field"><span>{label}</span><select aria-label={label} value={value} onChange={e=>onChange(e.target.value as MetricKey)}>{groups.map(group=><optgroup label={group} key={group}>{METRICS.filter(m=>m.group===group).map(m=><option key={m.key} value={m.key}>{m.label}</option>)}</optgroup>)}</select><small>{METRIC_BY_KEY[value].description}</small></label>;
}
type ChartOptions={split:SplitMode;colorBy:DotColorMode;sizeByMinutes:boolean;trend:boolean};
const CHART_OPTIONS_KEY='ztb.stats.chart.v1';
const DEFAULT_CHART_OPTIONS:ChartOptions={split:'mean',colorBy:'role',sizeByMinutes:false,trend:false};
function loadChartOptions():ChartOptions {
  try{
    const raw=JSON.parse(localStorage.getItem(CHART_OPTIONS_KEY)??'null');
    if(!raw||typeof raw!=='object')return DEFAULT_CHART_OPTIONS;
    // A custom split only makes sense for the axes it was dragged on, so start fresh.
    return {split:['mean','median','p75'].includes(raw.split)?raw.split:'mean',colorBy:['role','club','quadrant'].includes(raw.colorBy)?raw.colorBy:'role',sizeByMinutes:raw.sizeByMinutes===true,trend:raw.trend===true};
  }catch{return DEFAULT_CHART_OPTIONS;}
}
function Segmented<T extends string>({label,value,options,onChange}:{label:string;value:T;options:{id:T;label:string;disabled?:boolean;title?:string}[];onChange:(id:T)=>void}) {
  return <div className="stats-segmented" role="radiogroup" aria-label={label}><span>{label}</span>{options.map(o=><button key={o.id} role="radio" aria-checked={value===o.id} title={o.title} disabled={o.disabled} className={value===o.id?'is-active':''} onClick={()=>onChange(o.id)}>{o.label}</button>)}</div>;
}
export function StatsHub({onHome,onOpenBoard,onPersonalize}:{onHome:()=>void;onOpenBoard:()=>void;onPersonalize:()=>void}) {
  const [route,setRoute]=useState<StatsView>(()=>viewFromHash(window.location.hash));
  const [linkedPlayerId,setLinkedPlayerId]=useState<string|null>(()=>playerFromHash(window.location.hash));
  useEffect(()=>{const sync=()=>{if(window.location.hash.startsWith('#stats')){setRoute(viewFromHash(window.location.hash));setLinkedPlayerId(playerFromHash(window.location.hash));}};window.addEventListener('hashchange',sync);return ()=>window.removeEventListener('hashchange',sync);},[]);
  const navigate=(next:StatsView)=>{const hash=hashFor(next);if(window.location.hash!==hash)window.location.hash=hash;setRoute(next);window.scrollTo({top:0});};
  const [paletteOpen,setPaletteOpen]=useState(false),[matchClub,setMatchClub]=useState('all'),[matches,setMatches]=useState<MatchSummary[]>([]),[matchesLoading,setMatchesLoading]=useState(false);
  // ⌘K / Ctrl+K anywhere in the hub. The hub stays mounted while hidden, so check it is the visible mode.
  useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&!e.altKey&&e.key.toLowerCase()==='k'&&window.location.hash.startsWith('#stats')){e.preventDefault();setPaletteOpen(o=>!o);}};window.addEventListener('keydown',onKey);return ()=>window.removeEventListener('keydown',onKey);},[]);
  const {dark,toggleTheme}=useStudioTheme();
  const touch=useMediaQuery('(hover: none)');
  const {preferences}=useStudioPreferences();
  const [personalPlayers,setPersonalPlayers]=useState<PlayerStats[]>([]),[ownDataOpen,setOwnDataOpen]=useState(false),[editingId,setEditingId]=useState<string|null>(null);
  const [dataset,setDataset]=useState<StatsDataset>(statsDemo);
  // Default dataset: the site's daily Premier League snapshot, or the fictional demo when it is absent.
  const [defaultDataset,setDefaultDataset]=useState<StatsDataset>(statsDemo),[snapshotIndex,setSnapshotIndex]=useState<SnapshotIndex|null>(null),[loadingSnapshot,setLoadingSnapshot]=useState(true),[profilePlayer,setProfilePlayer]=useState<PlayerStats|null>(null);
  const userChoseData=useRef(false);
  const [xKey,setXKey]=useState<MetricKey>('progressivePasses'),[yKey,setYKey]=useState<MetricKey>('xa'),[per90,setPer90]=useState(true);
  const [club,setClub]=useState('all'),[role,setRole]=useState('all'),[minimum,setMinimum]=useState(270),[search,setSearch]=useState('');
  const [selectedId,setSelectedId]=useState<string|null>(null),[pinned,setPinned]=useState<string[]>([]),[averages,setAverages]=useState(true),[labels,setLabels]=useState(true);
  const [chartOptions,setChartOptions]=useState<ChartOptions>(loadChartOptions),[customSplit,setCustomSplit]=useState<CustomSplit>({x:null,y:null});
  const updateChartOptions=(patch:Partial<ChartOptions>)=>setChartOptions(current=>{const next={...current,...patch};try{localStorage.setItem(CHART_OPTIONS_KEY,JSON.stringify(next));}catch{/* storage unavailable: keep in memory */}return next;});
  useEffect(()=>{setCustomSplit({x:null,y:null});if(chartOptions.split==='custom')updateChartOptions({split:'mean'});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[xKey,yKey,per90]);
  const onCustomSplit=(next:CustomSplit)=>{setCustomSplit(next);if(chartOptions.split!=='custom')updateChartOptions({split:'custom'});};
  const [sort,setSort]=useState<{key:MetricKey|'name'|'minutes';ascending:boolean}>({key:'xa',ascending:false}),[page,setPage]=useState(0),[extraColumns,setExtraColumns]=useState<MetricKey[]>(['goals','xg','passAccuracy']);
  const [sourcesOpen,setSourcesOpen]=useState(false),client=usePitchSession(s=>s.client),[league,setLeague]=useState<PitchLeague|null>(null);
  const [progress,setProgress]=useState<{done:number;total:number}|null>(null),[error,setError]=useState(''),[toast,setToast]=useState(''),[heatmapPlayer,setHeatmapPlayer]=useState<PlayerStats|null>(null);
  const importController=useRef<AbortController|null>(null),clientRef=useRef<PitchApiClient|null>(null);
  useEffect(()=>{clientRef.current=client;},[client]);
  // The key is shared with the tactics board for this tab, so leaving Stats Analysis keeps it connected.
  useEffect(()=>()=>{importController.current?.abort();},[]);
  useEffect(()=>{
    const controller=new AbortController();
    void loadSnapshot('data/pl/players.json',controller.signal).then(snapshot=>{
      if(!snapshot)return;
      setDefaultDataset(snapshot);
      if(!userChoseData.current)setData(snapshot);
      void loadSnapshotIndex(controller.signal).then(setSnapshotIndex);
    }).finally(()=>{if(!controller.signal.aborted)setLoadingSnapshot(false);});
    return ()=>controller.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  // Open a player linked from the tactics board once the snapshot that contains them has loaded.
  useEffect(()=>{
    if(!linkedPlayerId||loadingSnapshot)return;
    const player=dataset.players.find(p=>p.id===linkedPlayerId);
    if(player){setClub('all');setRole('all');setSearch('');setMinimum(0);setSelectedId(player.id);setProfilePlayer(player);}
    else setError('That player is not in the current Stats Analysis data.');
    setLinkedPlayerId(null);
    if(window.location.hash.startsWith('#stats/player/'))window.history.replaceState(null,'',window.location.pathname+window.location.search+'#stats');
  },[linkedPlayerId,loadingSnapshot,dataset]);
  useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(''),4000);return ()=>clearTimeout(id);},[toast]);
  const clubs=useMemo(()=>[...new Set(dataset.players.map(p=>p.club))].sort(),[dataset]);
  const benchmark=useMemo(()=>dataset.players.filter(p=>(club==='all'||p.club===club)&&(role==='all'||p.role===role)&&p.minutes>=minimum&&(!search||`${p.name} ${p.club}`.toLowerCase().includes(search.toLowerCase()))),[dataset,club,role,minimum,search]);
  const filtered=useMemo(()=>[...benchmark,...personalPlayers],[benchmark,personalPlayers]);
  const allPlayers=useMemo(()=>[...dataset.players,...personalPlayers],[dataset,personalPlayers]);
  const sorted=useMemo(()=>sortPlayers(filtered,sort.key,sort.ascending,per90),[filtered,sort,per90]);
  const columns=[...new Set([xKey,yKey,...extraColumns])];
  useEffect(()=>{
    if(sort.key!=='name' && sort.key!=='minutes' && ![xKey,yKey,...extraColumns].includes(sort.key))setSort({key:yKey,ascending:false});
  },[xKey,yKey,extraColumns,sort.key]);
  const pageCount=Math.max(1,Math.ceil(sorted.length/12)),currentPage=Math.min(page,pageCount-1),pageRows=sorted.slice(currentPage*12,currentPage*12+12);
  useEffect(()=>setPage(0),[club,role,minimum,search,dataset,sort]);
  const selected=allPlayers.find(p=>p.id===selectedId);
  const resetFilters=()=>{setClub('all');setRole('all');setMinimum(0);setSearch('');};
  const chooseData=(next:StatsDataset)=>{userChoseData.current=true;setData(next);};
  const switchSeason=async(slug:string)=>{
    const next=await loadSnapshot(`data/pl/${slug}/players.json`);
    if(next){chooseData(next);setToast(`Showing ${snapshotLabel(next)}.`);}else setError('That season could not be loaded. Please try again.');
  };
  const setData=(next:StatsDataset)=>{const axes=availableAxes(next.players,xKey,yKey);setXKey(axes[0]);setYKey(axes[1]);setDataset(next);setClub('all');setRole('all');setSearch('');setMinimum(Math.min(270,Math.max(...next.players.map(p=>p.minutes),0)));setSelectedId(null);setPinned([]);setError('');};
  const disconnect=()=>{importController.current?.abort();usePitchSession.getState().disconnect();setLeague(null);setPersonalPlayers([]);setData(defaultDataset);setProgress(null);setHeatmapPlayer(null);setToast('Disconnected. Your key and imported session data have been cleared.');};
  const importSeason=async(target:PitchLeague,season:string,limit:number)=>{
    if(!client)return;
    const league=target;setLeague(target);
    importController.current?.abort();const controller=new AbortController();importController.current=controller;setError('');setProgress({done:0,total:0});
    try {const next=await client.importSeason(league,season,limit,(done,total)=>{if(!controller.signal.aborted)setProgress({done,total});},controller.signal);if(!controller.signal.aborted){chooseData({...next,label:league.name});usePitchSession.getState().setImported({...next,label:league.name});setSourcesOpen(false);setToast(`Imported ${next.players.length} players from ${next.matches} matches.`);}}
    catch(e){const cancelled=controller.signal.aborted;controller.abort();if(!cancelled)setError((e as Error).message);else setToast('Import cancelled. Your previous dataset has been kept.');}
    finally{if(importController.current===controller)setProgress(null);}
  };
  // Fixture list for the Match Centre and palette: the static snapshot's index, or the imported match list.
  useEffect(()=>{
    const controller=new AbortController();
    if(dataset.snapshot){
      setMatchesLoading(true);
      fetch(`data/pl/${seasonSlug(dataset.season)}/matches.json`,{signal:controller.signal,credentials:'omit'}).then(r=>r.ok&&r.headers.get('content-type')?.includes('json')?r.json():null)
        .then(raw=>{if(!controller.signal.aborted)setMatches(parseMatchesIndex(raw)?.matches??[]);}).catch(()=>{if(!controller.signal.aborted)setMatches([]);}).finally(()=>{if(!controller.signal.aborted)setMatchesLoading(false);});
    } else {setMatchesLoading(false);setMatches(dataset.source==='PitchAPI'&&client?(dataset.matchList??[]).map(m=>({id:m.id,date:m.date,time_utc:m.time_utc,home_team:m.home_team,away_team:m.away_team,score_home:m.score_home??null,score_away:m.score_away??null})):[]);}
    return ()=>controller.abort();
  },[dataset,client]);
  const openPlayerById=(playerId:string,name:string)=>{const p=dataset.players.find(x=>x.id===playerId)??dataset.players.find(x=>x.name===name);if(p)setProfilePlayer(p);else setToast(`${name} has no season profile in this dataset yet.`);};
  const currentMatch=route.view==='match'?matches.find(m=>m.id===route.id):undefined;
  const pin=(id:string)=>setPinned(current=>current.includes(id)?current.filter(p=>p!==id):current.length<5?[...current,id]:current);
  const changeSort=(key:typeof sort.key)=>setSort(current=>({key,ascending:current.key===key?!current.ascending:key==='name'}));
  const saveChart=()=>{try{exportChart(dataset.source,dataset.season,personalPlayers.length>0);setToast('Chart exported as a crisp, scalable SVG.');}catch(e){setError((e as Error).message);}};
  const benchmarkName=dataset.source==='Demo'?'the fictional demo':dataset.snapshot?snapshotLabel(dataset):dataset.source==='PitchAPI'?`Premier League · ${dataset.season}`:dataset.label??'your dataset';
  const addOwn=(players:PlayerStats[])=>{const next=addComparisons(personalPlayers,players);const axes=availableAxes(players.slice(0,1),xKey,yKey);setXKey(axes[0]);setYKey(axes[1]);setPersonalPlayers(next);setSelectedId(players[0]?.id??null);setToast(editingId?'Your player has been updated.':`Added ${players.length} personal player${players.length===1?'':'s'} to the comparison.`);};
  const openOwn=()=>{setEditingId(null);setOwnDataOpen(true);};
  const editOwn=(id:string)=>{setEditingId(id);setOwnDataOpen(true);};
  const removeOwn=(id:string)=>{setPersonalPlayers(current=>current.filter(p=>p.id!==id));setPinned(current=>current.filter(p=>p!==id));if(selectedId===id)setSelectedId(null);};
  const applyView=(view:SavedStatsView)=>{setXKey(view.xKey);setYKey(view.yKey);setPer90(view.per90);setMinimum(view.minimum);setRole(view.role);setClub(view.club==='all'||clubs.includes(view.club)?view.club:'all');setAverages(view.averages);setLabels(view.labels);setExtraColumns(view.columns);setSearch('');setToast('View applied. Any club absent from this dataset defaults to all clubs.');};
  const activePreset=PRESETS.find(p=>p.x===xKey&&p.y===yKey);
  return <div className={`stats-hub ${dark?'stats-dark':''}`} data-density={preferences.density}>
    <header className="stats-header"><a href="#" className="stats-brand" onClick={e=>{e.preventDefault();onHome();}}><img src="/ZTBLogo.png" alt=""/><span>ZaidTacticsBoard<small>FOOTBALL WORKSPACE</small></span></a><div className="stats-header-context"><span/> Data studio</div><nav aria-label="Studio navigation"><button onClick={onPersonalize} className="stats-icon-button" aria-label="Personalize workspace"><Palette size={17}/></button><button onClick={onHome} className="stats-icon-button" aria-label="Studio home"><Home size={16}/></button><button onClick={onOpenBoard} className="stats-button stats-board-link"><ArrowLeft size={14}/> Tactics board</button><button onClick={toggleTheme} className="stats-icon-button" aria-label={dark?'Switch to light mode':'Switch to dark mode'}>{dark?<Sun size={17}/>:<Moon size={17}/>}</button></nav></header>
    <main className="stats-main" data-view={route.view}>
      <div className="stats-title-row"><div><p className="stats-overline"><span className="stats-tiny-square"/> STATS ANALYSIS <span className="stats-beta">BETA</span></p><h1>Find the story in the numbers<span>.</span></h1><p className="stats-intro">Compare players. Explore patterns. See the game from a different angle.</p></div><div className="stats-title-actions"><button className="stats-button" onClick={openOwn} disabled={!!progress}><UserRound size={15}/> Add my data</button><button className="stats-button stats-button-primary" onClick={()=>setSourcesOpen(true)}><Database size={15}/>{client?'Manage data':'Connect your data'}<ArrowRight size={14}/></button></div></div>
      <div className={`stats-source-strip ${dataset.source==='Demo'||dataset.snapshot?.fixture?'is-demo':''}`}><span><i/>{dataset.source==='Demo'?<><strong>{loadingSnapshot?'Loading Premier League…':'Demo workspace'}</strong><span>{loadingSnapshot?'Fetching the latest snapshot. Showing fictional sample figures meanwhile.':'Fictional benchmark & illustrative figures. The Premier League snapshot is unavailable right now.'}</span></>:dataset.snapshot?<><strong>{snapshotLabel(dataset)}{dataset.snapshot.fixture&&' · FIXTURE (not real data)'}</strong><span>data: <a href="https://pitchapi.dev" target="_blank" rel="noreferrer">PitchAPI</a> · updated {new Date(dataset.updatedAt).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})} · {dataset.matches} matches</span>{snapshotIndex&&snapshotIndex.seasons.length>1&&<select className="stats-season-select" aria-label="Season" value={snapshotIndex.seasons.find(e=>e.season===dataset.season)?.slug??''} onChange={e=>void switchSeason(e.target.value)}>{snapshotIndex.seasons.map(e=><option key={e.slug} value={e.slug}>{e.label}</option>)}</select>}</>:<><strong>{dataset.source==='PitchAPI'?dataset.label??'Premier League':dataset.label??'Your imported table'}</strong><span>{dataset.source==='CSV'?`${dataset.players.length} players · imported CSV`:`${dataset.season} · ${dataset.source}${dataset.matches?` · ${dataset.matches} completed matches`:''}`}</span></>}</span><button onClick={()=>setSourcesOpen(true)} className="stats-text-button">{progress?`Importing ${progress.done}/${progress.total||'…'}`:'Data sources'} <ArrowRight size={13}/></button></div>
      <nav className="mc-tabs" aria-label="Stats sections">
        {([['explorer','Player explorer','Players'],['matches','Match Centre','Matches'],['daily','Guess the player','Daily game']] as const).map(([v,label,short])=>{const active=route.view===v||(v==='matches'&&route.view==='match');return <a key={v} href={hashFor({view:v} as StatsView)} aria-current={active?'page':undefined} aria-label={label} className={active?'is-active':''} onClick={e=>{e.preventDefault();navigate({view:v} as StatsView);}}><span className="mc-tab-long">{label}</span><span className="mc-tab-short" aria-hidden="true">{short}</span></a>;})}
        <button className="mc-palette-trigger" onClick={()=>setPaletteOpen(true)} aria-label="Search players, clubs and matches (Ctrl+K)"><Search size={14}/><span>Search</span><kbd>{typeof navigator!=='undefined'&&/Mac|iP/.test(navigator.platform)?'⌘':'Ctrl'} K</kbd></button>
      </nav>
      {route.view==='matches'&&<section className="mc-view" aria-labelledby="mc-title"><h2 id="mc-title" className="mc-view-title">Match Centre</h2><MatchList matches={matches} loading={matchesLoading} onOpen={id=>navigate({view:'match',id})} club={matchClub} setClub={setMatchClub}/></section>}
      {route.view==='match'&&<section className="mc-view">{currentMatch?<MatchDetail key={currentMatch.id} match={currentMatch} dataset={dataset} client={client} onBack={()=>navigate({view:'matches'})} onPlayer={openPlayerById} onOpenBoard={onOpenBoard} onToast={setToast}/>:matchesLoading?<p className="mc-loading" role="status">Loading match…</p>:<div className="mc-empty-state"><h3>Match not found</h3><p>It may belong to another season. Pick a season above, or browse all matches.</p><button className="stats-button" onClick={()=>navigate({view:'matches'})}>All matches</button></div>}</section>}
      {route.view==='daily'&&<section className="mc-view"><GuessThePlayer dataset={defaultDataset} onProfile={p=>setProfilePlayer(p)}/></section>}
      {route.view==='explorer'&&<>
      <SavedViews current={{xKey,yKey,per90,minimum,role,club,averages,labels,columns:extraColumns}} onApply={applyView}/>
      {personalPlayers.length>0&&<section className="stats-personal-strip" aria-label="Your comparison players"><div className="stats-personal-heading"><span><span className="stats-own-diamond"/> YOUR COMPARISON PLAYERS <b>{personalPlayers.length}</b></span><button className="stats-text-button" onClick={()=>downloadFile(exportCsv(personalPlayers,METRICS.map(m=>m.key),false,{baseSource:'Personal',baseSample:'Your sample'}),'text/csv','my-comparison-players.csv')}><Download size={12}/> Save my players</button></div><div className="stats-personal-chips">{personalPlayers.map(p=><div key={p.id} className={selectedId===p.id?'is-active':''}><button onClick={()=>setSelectedId(p.id)}>{p.name}</button><button aria-label={`Edit ${p.name}`} onClick={()=>editOwn(p.id)}><Pencil size={11}/></button><button aria-label={`Remove ${p.name} from comparison`} onClick={()=>removeOwn(p.id)}><X size={12}/></button></div>)}<button className="stats-text-button" disabled={!!progress} onClick={openOwn}><Plus size={13}/> Add another</button></div><p>Your players stay visible while filters refine the benchmark. Averages and percentiles use the benchmark only.{dataset.source==='Demo'?' This benchmark is fictional; connect PitchAPI to compare with professionals.':''}</p></section>}
      {error&&!sourcesOpen&&<p role="alert" className="stats-error">{error}</p>}
      <section className="stats-filter-bar" aria-label="Benchmark player filters">
        <label className="stats-search"><Search size={16}/><input aria-label="Search players or clubs" placeholder="Search players or clubs…" value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button className="stats-icon-button" aria-label="Clear search" onClick={()=>setSearch('')}><X size={13}/></button>}</label>
        <label className="stats-inline-field"><span>Benchmark club</span><select aria-label="Club filter" value={club} onChange={e=>setClub(e.target.value)}><option value="all">All clubs</option>{clubs.map(c=><option key={c}>{c}</option>)}</select></label>
        <label className="stats-inline-field" title="Broad role grouped from lineups, weighted by minutes"><span>Lineup role</span><select aria-label="Role filter" value={role} onChange={e=>setRole(e.target.value)}><option value="all">All roles</option>{Object.keys(ROLE_COLORS).map(r=><option key={r}>{r}</option>)}</select></label>
        <label className="stats-inline-field stats-minutes"><span>Min. minutes</span><input type="number" aria-label="Minimum minutes" min="0" max="10000" step="90" value={minimum} onChange={e=>setMinimum(Math.max(0,Math.min(10000,Number(e.target.value)||0)))}/></label>
        <button onClick={resetFilters} className="stats-icon-button" aria-label="Reset player filters" title="Reset filters"><RotateCcw size={15}/></button>
      </section>
      <div className="stats-workspace">
        <aside className="stats-controls stats-panel"><div className="stats-panel-heading"><h2>Build your view</h2><SlidersHorizontal size={15}/></div>
          <MetricSelect label="X axis · horizontal" value={xKey} onChange={setXKey}/>
          <button className="stats-swap" onClick={()=>{setXKey(yKey);setYKey(xKey);}}><ArrowDownUp size={13}/> Swap axes</button>
          <MetricSelect label="Y axis · vertical" value={yKey} onChange={setYKey}/>
          <div className="stats-units" role="group" aria-label="Statistic units"><button aria-pressed={per90} className={per90?'active':''} onClick={()=>setPer90(true)}>Per 90</button><button aria-pressed={!per90} className={!per90?'active':''} onClick={()=>setPer90(false)}>Totals</button></div>
          <div className="stats-control-section"><p className="stats-overline"><Sparkles size={12}/> QUICK VIEWS</p><div className="stats-presets">{PRESETS.map(p=><button key={p.name} aria-pressed={activePreset===p} className={activePreset===p?'active':''} onClick={()=>{setXKey(p.x);setYKey(p.y);}}>{p.name}{activePreset===p?<Check size={13}/>:<ArrowRight size={12}/>}</button>)}</div></div>
          <div className="stats-display-options"><label><input type="checkbox" checked={averages} onChange={e=>setAverages(e.target.checked)}/> Show quadrants</label><label><input type="checkbox" checked={labels} onChange={e=>setLabels(e.target.checked)}/> Label standout players</label></div>
        </aside>
        <section className="stats-chart-panel stats-panel" aria-labelledby="scatter-title"><div className="stats-chart-heading"><div><p className="stats-overline">PLAYER EXPLORER</p><h2 id="scatter-title">{activePreset?.name??'Your custom comparison'}</h2><p>{activePreset?.note??`${METRIC_BY_KEY[xKey].short} meets ${METRIC_BY_KEY[yKey].short}.`}</p></div><button className="stats-icon-button" title="Export chart as SVG" aria-label="Export chart as SVG" onClick={saveChart}><Download size={17}/></button></div>
          <div className="stats-plot-summary"><span className="stats-summary-hint">{touch?'Tap a dot for details · tap a quadrant tile to focus it':'Hover a dot for details · click a quadrant to focus it · drag the ⊕ to move the split'}</span><div className="stats-legend">{personalPlayers.length>0&&<span><span className="stats-own-diamond"/> Yours</span>}{chartOptions.colorBy==='club'?<span><i className="stats-legend-club"/> Club colours</span>:chartOptions.colorBy==='quadrant'?QUADRANTS.map(q=><span key={q}><i style={{background:`var(--stats-q-${q}-ink)`}}/>{quadrantNames(xKey,yKey,chartOptions.split)[q]}</span>):preferences.colorMode==='accent'?<span><i style={{background:'var(--stats-accent)'}}/> Benchmark</span>:Object.entries(ROLE_COLORS).filter(([r])=>benchmark.some(p=>p.role===r)).map(([r,color])=><span key={r}><i style={{background:color}}/>{r}</span>)}{chartOptions.sizeByMinutes&&<span><i className="stats-legend-size"/> Size = minutes</span>}</div></div>
          <div className="stats-chart-toolbar">
            <Segmented label="Split" value={chartOptions.split} onChange={split=>{updateChartOptions({split});if(split!=='custom')setCustomSplit({x:null,y:null});setAverages(true);}} options={[{id:'mean',label:SPLIT_LABELS.mean},{id:'median',label:SPLIT_LABELS.median},{id:'p75',label:SPLIT_LABELS.p75},...(customSplit.x===null?[]:[{id:'custom' as const,label:SPLIT_LABELS.custom,title:'Your dragged split'}])]}/>
            <Segmented label="Colour" value={chartOptions.colorBy} onChange={colorBy=>updateChartOptions({colorBy})} options={[{id:'role',label:'Role'},{id:'club',label:'Club'},{id:'quadrant',label:'Quadrant'}]}/>
            <div className="stats-toggle-chips">
              <button aria-pressed={chartOptions.sizeByMinutes} className={chartOptions.sizeByMinutes?'is-active':''} onClick={()=>updateChartOptions({sizeByMinutes:!chartOptions.sizeByMinutes})} title="Size dots by minutes played"><Circle size={12}/> Minutes size</button>
              <button aria-pressed={chartOptions.trend} className={chartOptions.trend?'is-active':''} onClick={()=>updateChartOptions({trend:!chartOptions.trend})} title="Show the line of best fit through the benchmark"><TrendingUp size={13}/> Trend</button>
            </div>
          </div>
          <ScatterPlot players={filtered} xKey={xKey} yKey={yKey} per90={per90} selectedId={selectedId} pinned={pinned} onSelect={setSelectedId} averages={averages} labels={labels} source={dataset.source} season={dataset.season} preferences={preferences} split={chartOptions.split} customSplit={customSplit} onCustomSplit={onCustomSplit} colorBy={chartOptions.colorBy} sizeByMinutes={chartOptions.sizeByMinutes} trend={chartOptions.trend}/>
          {!benchmark.length&&personalPlayers.length>0&&<p className="stats-missing">No benchmark players match these filters. Your players are still shown.</p>}
          {!benchmark.length&&<button className="stats-empty-reset stats-text-button" onClick={resetFilters}>Clear filters to see players <ArrowRight size={13}/></button>}
        </section>
        <PlayerSpotlight player={selected} players={benchmark} allPlayers={allPlayers} xKey={xKey} yKey={yKey} per90={per90} pinned={pinned} onPin={pin} onSelect={setSelectedId} onClear={()=>setSelectedId(null)} onHeatmap={setHeatmapPlayer} canHeatmap={!!client&&dataset.source==='PitchAPI'&&!selected?.personal} onEdit={()=>{if(selected)editOwn(selected.id);}} radarPool={dataset.players} onProfile={setProfilePlayer}/>
      </div>
      <section className="stats-table-panel stats-panel" aria-labelledby="stats-table-title"><div className="stats-table-top"><div><h2 id="stats-table-title">The numbers behind the dots <span>{filtered.length}</span></h2><p>{per90?'Counting statistics per 90 minutes':'Counting statistics as sample totals'} · percentages stay percentages</p></div><div className="stats-table-actions"><details className="stats-columns"><summary><Settings2 size={14}/> Columns</summary><div>{METRICS.filter(m=>m.key!==xKey&&m.key!==yKey).map(m=><label key={m.key}><input type="checkbox" checked={extraColumns.includes(m.key)} onChange={e=>setExtraColumns(current=>e.target.checked?[...current,m.key]:current.filter(k=>k!==m.key))}/>{m.label}</label>)}</div></details><button className="stats-button" disabled={!filtered.length} onClick={()=>{downloadFile(exportCsv(sorted,columns,per90,{baseSource:dataset.source,baseSample:dataset.season}),'text/csv',`zaid-stats-${dataset.source.toLowerCase()}.csv`);setToast('Exported all filtered players.');}}><Download size={14}/><span>Export CSV</span></button></div></div>
        <div className="stats-table-scroll"><table><thead><tr><th aria-sort={sort.key==='name'?(sort.ascending?'ascending':'descending'):'none'}><button onClick={()=>changeSort('name')}>Player <ArrowDownUp size={11}/></button></th><th>Club</th><th>Role</th><th aria-sort={sort.key==='minutes'?(sort.ascending?'ascending':'descending'):'none'}><button onClick={()=>changeSort('minutes')}>Minutes <ArrowDownUp size={11}/></button></th>{columns.map(key=><th key={key} aria-sort={sort.key===key?(sort.ascending?'ascending':'descending'):'none'}><button title={METRIC_BY_KEY[key].description} onClick={()=>changeSort(key)}>{metricLabel(key,per90)} {sort.key===key?<ArrowDown size={11} style={{transform:sort.ascending?'rotate(180deg)':undefined}}/>:<ArrowDownUp size={11}/>}</button></th>)}</tr></thead><tbody>{pageRows.map(p=><tr key={p.id} className={`${p.id===selectedId?'is-selected':''} ${p.personal?'is-personal':''}`}><td><button className="stats-player-name" onClick={()=>setSelectedId(p.id)} aria-pressed={p.id===selectedId}><span style={{color:ROLE_COLORS[p.role],background:ROLE_COLORS[p.role]+'16'}}>{p.name.split(' ').map(w=>w[0]).slice(0,2).join('')}</span><span className="stats-player-text">{p.name}<small>{p.club}</small></span>{p.personal&&<em className="stats-yours-label">Yours</em>}{pinned.includes(p.id)&&<span className="stats-pin-dot"/>}</button></td><td>{p.club}</td><td><span className="stats-role-tag" style={{color:ROLE_COLORS[p.role]}}>{p.role}</span></td><td>{p.minutes.toLocaleString()}</td>{columns.map(key=><td key={key} title={p.metrics[key]===null?'Unavailable or incomplete for this player’s sample':undefined}>{formatStat(metricValue(p,key,per90),key)}</td>)}</tr>)}</tbody></table>{!pageRows.length&&<div className="stats-table-empty"><Search size={22}/><h3>No players match these filters</h3><p>Try a different name, club, role, or minutes threshold.</p><button className="stats-button" onClick={resetFilters}>Reset filters</button></div>}</div>
        <div className="stats-table-bottom"><span>{sorted.length?`${currentPage*12+1}–${Math.min((currentPage+1)*12,sorted.length)} of ${sorted.length} players`:'0 players'} <span className="stats-table-missing-note">· — means unavailable, not zero</span></span><div><button className="stats-icon-button" aria-label="Previous table page" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}><ChevronLeft size={15}/></button><span>{currentPage+1} / {pageCount}</span><button className="stats-icon-button" aria-label="Next table page" disabled={currentPage===pageCount-1} onClick={()=>setPage(currentPage+1)}><ChevronRight size={15}/></button></div></div>
      </section>
      </>}
      <footer className="stats-footer"><span><BarChart3 size={13}/> ZaidTacticsBoard · Data studio</span><span>{dataset.source==='Demo'?'Demo only · fictional players and figures':dataset.snapshot?<>Data: <a href="https://pitchapi.dev" target="_blank" rel="noreferrer">PitchAPI</a> · snapshot updated {new Date(dataset.updatedAt).toLocaleString('en-GB')}</>:`${dataset.source==='PitchAPI'?'Data: PitchAPI':dataset.source} · Imported ${new Date(dataset.updatedAt).toLocaleString()}`}</span></footer>
    </main>
    {toast&&<div className="stats-toast" role="status"><Check size={15}/>{toast}</div>}
    <DataSourceDialog open={sourcesOpen} onClose={()=>setSourcesOpen(false)} client={client} league={league} onConnect={(next,l)=>{usePitchSession.getState().connect(next,[l]);void next.leagues().then(all=>{if(usePitchSession.getState().client===next)usePitchSession.setState({leagues:all});}).catch(()=>{});setLeague(l);setError('');}} onDisconnect={disconnect} onImport={importSeason} progress={progress} onCancel={()=>importController.current?.abort()} onOwnData={openOwn} onDemo={()=>chooseData(statsDemo)} onLive={()=>{chooseData(defaultDataset);setSourcesOpen(false);}} liveAvailable={!!defaultDataset.snapshot} liveLabel={defaultDataset.snapshot?snapshotLabel(defaultDataset):''} error={error}/>
    <CommandPalette open={paletteOpen} onClose={()=>setPaletteOpen(false)} players={dataset.players} matches={matches} onPlayer={p=>{if(route.view!=='explorer')navigate({view:'explorer'});setSelectedId(p.id);setProfilePlayer(p);}} onClub={c=>{navigate({view:'explorer'});setClub(c);}} onMatch={id=>navigate({view:'match',id})} onView={v=>navigate({view:v})}/>
    <OwnDataDialog open={ownDataOpen} player={personalPlayers.find(p=>p.id===editingId)} onClose={()=>setOwnDataOpen(false)} onCompare={addOwn} onDataset={next=>{chooseData(next);setToast(`Opened ${next.players.length} players from your dataset.`);}} benchmarkName={benchmarkName}/>
    <PlayerProfileDialog player={profilePlayer} players={dataset.players} context={dataset.snapshot?snapshotLabel(dataset):dataset.source==='Demo'?'Demo · fictional':dataset.source==='PitchAPI'?`Premier League ${dataset.season}`:dataset.label??'Imported data'} attribution={dataset.snapshot?.fixture?'FIXTURE · not real data':dataset.source==='PitchAPI'?'Data: PitchAPI':dataset.source==='Demo'?'Fictional demo data':'Data: user import'} onClose={()=>setProfilePlayer(null)} onError={setError} onOpenPlayer={setProfilePlayer}/>
    <HeatmapDialog player={heatmapPlayer} matches={dataset.matchList??[]} client={client} onClose={()=>setHeatmapPlayer(null)}/>
  </div>;
}
