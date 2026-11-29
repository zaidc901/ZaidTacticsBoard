import { useEffect, useMemo, useRef, useState } from 'react';
import { useElementSize } from '../../hooks/useElementSize';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import type { StudioPreferences } from '../../utils/studioPreferences';
import type { MetricKey, PlayerStats } from '../../types/stats';
import { clubColors } from '../../utils/clubColors';
import { correlation, formatStat, METRIC_BY_KEY, metricLabel, metricValue, niceDomain, ROLE_COLORS } from '../../utils/statsMetrics';
import { countQuadrants, DotColorMode, linearFit, percentileRank, Quadrant, quadrantNames, quadrantOf, QUADRANTS, rankWording, SPLIT_LABELS, SplitMode, splitValue } from '../../utils/statsQuadrants';

export type CustomSplit = { x: number | null; y: number | null };
type Props={players:PlayerStats[];xKey:MetricKey;yKey:MetricKey;per90:boolean;selectedId:string|null;pinned:string[];onSelect:(id:string)=>void;averages:boolean;labels:boolean;source:string;season:string;preferences:StudioPreferences;
  split?:SplitMode;customSplit?:CustomSplit;onCustomSplit?:(next:CustomSplit)=>void;colorBy?:DotColorMode;sizeByMinutes?:boolean;trend?:boolean};

const QUADRANT_INK:Record<Quadrant,string>={tr:'var(--stats-q-tr-ink)',tl:'var(--stats-q-tl-ink)',br:'var(--stats-q-br-ink)',bl:'var(--stats-q-bl-ink)'};
const QUADRANT_FILL:Record<Quadrant,string>={tr:'var(--stats-q-tr)',tl:'var(--stats-q-tl)',br:'var(--stats-q-br)',bl:'var(--stats-q-bl)'};

export function ScatterPlot({players,xKey,yKey,per90,selectedId,pinned,onSelect,averages,labels,source,season,preferences,split='mean',customSplit,onCustomSplit,colorBy='role',sizeByMinutes=false,trend=false}:Props) {
  const {ref,size}=useElementSize<HTMLDivElement>();
  const svgRef=useRef<SVGSVGElement|null>(null);
  const [hover,setHover]=useState<string|null>(null);
  // Touch has no hover: the tapped (selected) player gets the detail card instead.
  const touch=useMediaQuery('(hover: none)');
  const [focus,setFocus]=useState<Quadrant|null>(null);
  const [dragging,setDragging]=useState(false);
  useEffect(()=>setFocus(null),[xKey,yKey,per90,split]);
  const width=Math.max(280,size.width);
  // Bold scale: type, dots and badges grow with the panel. Height follows width, never below the user's preference.
  const k=width>=900?1.25:width>=640?1.12:1;
  const height=width<480?Math.min(400,Math.max(360,preferences.chartHeight)):Math.round(Math.min(780,Math.max(preferences.chartHeight,width*.6)));
  const compact=width<520;
  const margin={left:Math.round(62*k),right:28,top:30,bottom:Math.round(62*k)},plotWidth=width-margin.left-margin.right,plotHeight=height-margin.top-margin.bottom;
  const points=useMemo(()=>players.flatMap(player=>{const x=metricValue(player,xKey,per90),y=metricValue(player,yKey,per90);return x===null||y===null?[]:[{player,x,y}];}),[players,xKey,yKey,per90]);
  const [xMin,xMax]=niceDomain(points.map(p=>p.x)),[yMin,yMax]=niceDomain(points.map(p=>p.y));
  const sx=(v:number)=>margin.left+(v-xMin)/(xMax-xMin)*plotWidth;
  const sy=(v:number)=>margin.top+plotHeight-(v-yMin)/(yMax-yMin)*plotHeight;
  const clampX=(v:number)=>Math.max(xMin,Math.min(xMax,v)),clampY=(v:number)=>Math.max(yMin,Math.min(yMax,v));
  const benchmarkPoints=useMemo(()=>points.filter(p=>!p.player.personal),[points]);
  const benchX=useMemo(()=>benchmarkPoints.map(p=>p.x),[benchmarkPoints]),benchY=useMemo(()=>benchmarkPoints.map(p=>p.y),[benchmarkPoints]);
  const splitX=splitValue(benchX,split,customSplit?.x),splitY=splitValue(benchY,split,customSplit?.y);
  const hasSplit=averages&&splitX!==null&&splitY!==null;
  const qx=hasSplit?sx(clampX(splitX!)):0,qy=hasSplit?sy(clampY(splitY!)):0;
  const names=quadrantNames(xKey,yKey,split);
  const counts=hasSplit?countQuadrants(benchmarkPoints,splitX!,splitY!):null;
  const quadrantFor=(x:number,y:number)=>hasSplit?quadrantOf(x,y,splitX!,splitY!):null;
  const fit=trend?linearFit(benchmarkPoints):null;
  const maxMinutes=Math.max(1,...points.map(p=>p.player.minutes));
  const priority=new Set([...points].sort((a,b)=>(b.x/(xMax||1)+b.y/(yMax||1))-(a.x/(xMax||1)+a.y/(yMax||1))).slice(0,width<480?3:6).map(p=>p.player.id));
  const active=points.find(p=>p.player.id===(hover??(touch?selectedId:null)));
  const r=correlation(benchmarkPoints);
  const leaderX=benchmarkPoints.reduce<typeof benchmarkPoints[number]|null>((best,p)=>!best||p.x>best.x?p:best,null);
  const leaderY=benchmarkPoints.reduce<typeof benchmarkPoints[number]|null>((best,p)=>!best||p.y>best.y?p:best,null);

  const dotColor=(player:PlayerStats,x:number,y:number)=>{
    if(player.personal)return 'var(--stats-accent)';
    if(colorBy==='club')return clubColors(player.club.split(' / ').at(-1)??player.club).primary;
    if(colorBy==='quadrant'){const q=quadrantFor(x,y);return q?QUADRANT_INK[q]:'var(--stats-muted)';}
    return preferences.colorMode==='accent'?'var(--stats-accent)':ROLE_COLORS[player.role];
  };
  const basePoint=preferences.pointSize*k*1.2;
  const radiusFor=(player:PlayerStats)=>sizeByMinutes?basePoint*(0.6+0.95*Math.sqrt(player.minutes/maxMinutes)):basePoint;
  const dimmed=(x:number,y:number,id:string)=>{
    if(focus&&quadrantFor(x,y)!==focus)return true;
    return Boolean(hover&&hover!==id&&!focus);
  };

  const labelledRects:{x:number;y:number;width:number;height:number}[]=[];
  // Reserve the quadrant badges so player labels never sit on top of them.
  const badgeBoxes:{q:Quadrant;x:number;y:number;width:number;anchor:'start'|'end'}[]=[];
  if(hasSplit&&!compact){
    for(const q of QUADRANTS){
      const right=q==='tr'||q==='br',top=q==='tr'||q==='tl';
      const regionW=right?width-margin.right-qx:qx-margin.left,regionH=top?qy-margin.top:height-margin.bottom-qy;
      if(regionW<130||regionH<44)continue;
      const text=`${names[q]} · ${counts![q]}`,w=Math.min(regionW-12,text.length*7.1*k+34);
      const x=right?width-margin.right-10:margin.left+10,y=top?margin.top+10:height-margin.bottom-10-24*k;
      badgeBoxes.push({q,x,y,width:w,anchor:right?'end':'start'});
      labelledRects.push({x:right?x-w:x,y,width:w,height:24*k});
    }
  }
  const placedLabels=points.filter(p=>labels&&priority.has(p.player.id)||pinned.includes(p.player.id)||p.player.id===selectedId||p.player.personal).sort((a,b)=>Number(b.player.id===selectedId)-Number(a.player.id===selectedId)).flatMap(p=>{
    const name=p.player.personal?(p.player.name.length>18?p.player.name.slice(0,17)+'…':p.player.name):p.player.name.split(' ').at(-1)??p.player.name,w=Math.min(150,name.length*7.4*k+10),x=Math.min(width-margin.right-w,Math.max(margin.left,sx(p.x)+9));
    const lh=16*k;for(const dy of [-lh-2,10,-2*lh-4,2*lh]) {const y=Math.min(height-margin.bottom-lh,Math.max(margin.top,sy(p.y)+dy));const box={x,y,width:w,height:lh};if(labelledRects.some(b=>x<b.x+b.width&&x+w>b.x&&y<b.y+b.height&&y+lh>b.y))continue;labelledRects.push(box);return [{id:p.player.id,name,x,y,dim:dimmed(p.x,p.y,p.player.id)&&p.player.id!==selectedId}];}
    return [];
  });

  // Dragging the crosshair handle sets a custom split in data units.
  const dataFromPointer=(event:React.PointerEvent)=>{
    const svg=svgRef.current;if(!svg)return null;
    const rect=svg.getBoundingClientRect(),scale=width/rect.width;
    const px=(event.clientX-rect.left)*scale,py=(event.clientY-rect.top)*scale;
    return {x:clampX(xMin+(px-margin.left)/plotWidth*(xMax-xMin)),y:clampY(yMin+(margin.top+plotHeight-py)/plotHeight*(yMax-yMin))};
  };
  const startDrag=(event:React.PointerEvent<SVGGElement>)=>{if(!onCustomSplit)return;event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);setDragging(true);setHover(null);};
  const moveDrag=(event:React.PointerEvent<SVGGElement>)=>{if(!dragging||!onCustomSplit)return;const next=dataFromPointer(event);if(next)onCustomSplit(next);};
  const endDrag=(event:React.PointerEvent<SVGGElement>)=>{if(!dragging)return;setDragging(false);if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);};
  const nudgeSplit=(event:React.KeyboardEvent<SVGGElement>)=>{
    if(!onCustomSplit||!hasSplit)return;
    const stepX=(xMax-xMin)/50,stepY=(yMax-yMin)/50,moves:Record<string,[number,number]>={ArrowLeft:[-stepX,0],ArrowRight:[stepX,0],ArrowUp:[0,stepY],ArrowDown:[0,-stepY]};
    const move=moves[event.key];if(!move)return;event.preventDefault();
    onCustomSplit({x:clampX(splitX!+move[0]),y:clampY(splitY!+move[1])});
  };

  const activeQuadrant=active?quadrantFor(active.x,active.y):null;
  const activeRankX=active?percentileRank(benchX,active.x):null;
  const activeRankY=active?percentileRank(benchY,active.y):null;
  const activeClub=active?clubColors(active.player.club.split(' / ').at(-1)??active.player.club):null;

  return <>
    {points.length>0&&<div className="stats-headline" aria-label="Headline numbers for this view">
      <div className="stats-headline-tile"><span>Players plotted</span><strong>{points.length}</strong><small>{benchmarkPoints.length===points.length?'in the benchmark':`${benchmarkPoints.length} benchmark · ${points.length-benchmarkPoints.length} yours`}</small></div>
      {leaderX&&<button type="button" className="stats-headline-tile is-leader" onClick={()=>onSelect(leaderX.player.id)} title={`Select ${leaderX.player.name}`}><span title={metricLabel(xKey,per90)}>Top {METRIC_BY_KEY[xKey].short}</span><strong>{formatStat(leaderX.x,xKey)}</strong><small><i style={{background:clubColors(leaderX.player.club.split(' / ').at(-1)??leaderX.player.club).primary}}/>{leaderX.player.name}</small></button>}
      {leaderY&&<button type="button" className="stats-headline-tile is-leader" onClick={()=>onSelect(leaderY.player.id)} title={`Select ${leaderY.player.name}`}><span title={metricLabel(yKey,per90)}>Top {METRIC_BY_KEY[yKey].short}</span><strong>{formatStat(leaderY.y,yKey)}</strong><small><i style={{background:clubColors(leaderY.player.club.split(' / ').at(-1)??leaderY.player.club).primary}}/>{leaderY.player.name}</small></button>}
      {hasSplit&&counts&&<button type="button" className={`stats-headline-tile is-quadrant${focus==='tr'?' is-active':''}`} onClick={()=>setFocus(f=>f==='tr'?null:'tr')} style={{['--tile-ink' as string]:QUADRANT_INK.tr,['--tile-fill' as string]:QUADRANT_FILL.tr}}><span>{names.tr}</span><strong>{counts.tr}<em>{benchmarkPoints.length?Math.round(counts.tr/benchmarkPoints.length*100):0}%</em></strong><small>{focus==='tr'?'Focused on the chart':'Click to focus'}</small></button>}
    </div>}
    <div ref={ref} className={`stats-scatter-wrap${dragging?' is-dragging':''}${focus?' has-focus':''}`} data-animate={points.length<=500}>
      <svg ref={svgRef} id="stats-scatter-svg" viewBox={`0 0 ${width} ${height}`} role="group" aria-label={`${metricLabel(xKey,per90)} versus ${metricLabel(yKey,per90)}. Select a player to inspect.`} style={{display:'block',width:'100%',background:'var(--stats-panel)'}}>
        <title>{`${metricLabel(xKey,per90)} vs ${metricLabel(yKey,per90)} · ${season} · ${source==='Demo'?'Fictional demo data':source}`}</title>
        <desc>Every dot is a player. Coloured quadrants split the benchmark at the chosen line. Diamond markers are personal data.</desc>
        <defs><clipPath id="stats-plot-clip"><rect x={margin.left} y={margin.top} width={plotWidth} height={plotHeight}/></clipPath></defs>
        {hasSplit&&<g className="stats-quadrants">
          {QUADRANTS.map(q=>{
            const right=q==='tr'||q==='br',top=q==='tr'||q==='tl';
            const x=right?qx:margin.left,y=top?margin.top:qy,w=right?width-margin.right-qx:qx-margin.left,h=top?qy-margin.top:height-margin.bottom-qy;
            return <rect key={q} x={x} y={y} width={Math.max(0,w)} height={Math.max(0,h)} fill={QUADRANT_FILL[q]} opacity={focus&&focus!==q?.35:1} className="stats-quadrant-rect"/>;
          })}
        </g>}
        {Array.from({length:6},(_,i)=>{
          const x=xMin+(xMax-xMin)*i/5,y=yMin+(yMax-yMin)*i/5;
          return <g key={i}>
            {preferences.grid&&<line x1={sx(x)} x2={sx(x)} y1={margin.top} y2={height-margin.bottom} stroke="var(--stats-grid)" />}
            {preferences.grid&&<line x1={margin.left} x2={width-margin.right} y1={sy(y)} y2={sy(y)} stroke="var(--stats-grid)" />}
            <text x={sx(x)} y={height-margin.bottom+24*k} textAnchor="middle" fill="var(--stats-muted)" fontSize={11.5*k} fontWeight="550">{formatStat(x,xKey)}</text>
            <text x={margin.left-12} y={sy(y)+4} textAnchor="end" fill="var(--stats-muted)" fontSize={11.5*k} fontWeight="550">{formatStat(y,yKey)}</text>
          </g>;
        })}
        {fit&&<line clipPath="url(#stats-plot-clip)" className="stats-trend-line" x1={sx(xMin)} y1={sy(fit.intercept+fit.slope*xMin)} x2={sx(xMax)} y2={sy(fit.intercept+fit.slope*xMax)} stroke="var(--stats-ink)" strokeWidth="1.4" strokeDasharray="6 5" opacity=".42"/>}
        {hasSplit&&<g stroke="var(--stats-muted)" strokeDasharray="3 5" strokeWidth="1" opacity=".75" pointerEvents="none"><line x1={qx} x2={qx} y1={margin.top} y2={height-margin.bottom}/><line x1={margin.left} x2={width-margin.right} y1={qy} y2={qy}/></g>}
        {hasSplit&&!(active&&!dragging)&&<g pointerEvents="none" className="stats-split-markers">
          <rect x={qx-26*k} y={height-margin.bottom+9*k} width={52*k} height={21*k} rx={6} fill="var(--stats-accent)"/>
          <text x={qx} y={height-margin.bottom+23.5*k} textAnchor="middle" fontSize={11.5*k} fontWeight="800" fill="var(--stats-panel)">{formatStat(splitX,xKey)}</text>
          <rect x={margin.left-58*k} y={qy-10.5*k} width={52*k} height={21*k} rx={6} fill="var(--stats-accent)"/>
          <text x={margin.left-32*k} y={qy+4*k} textAnchor="middle" fontSize={11.5*k} fontWeight="800" fill="var(--stats-panel)">{formatStat(splitY,yKey)}</text>
        </g>}
        {active&&!dragging&&<g pointerEvents="none" className="stats-crosshair">
          <line x1={sx(active.x)} x2={sx(active.x)} y1={sy(active.y)} y2={height-margin.bottom} stroke="var(--stats-ink)" strokeOpacity=".25" strokeDasharray="2 3"/>
          <line x1={margin.left} x2={sx(active.x)} y1={sy(active.y)} y2={sy(active.y)} stroke="var(--stats-ink)" strokeOpacity=".25" strokeDasharray="2 3"/>
          <rect x={sx(active.x)-26*k} y={height-margin.bottom+9*k} width={52*k} height={21*k} rx={6} fill="var(--stats-ink)"/>
          <text x={sx(active.x)} y={height-margin.bottom+23.5*k} textAnchor="middle" fontSize={11.5*k} fontWeight="800" fill="var(--stats-panel)">{formatStat(active.x,xKey)}</text>
          <rect x={margin.left-58*k} y={sy(active.y)-10.5*k} width={52*k} height={21*k} rx={6} fill="var(--stats-ink)"/>
          <text x={margin.left-32*k} y={sy(active.y)+4*k} textAnchor="middle" fontSize={11.5*k} fontWeight="800" fill="var(--stats-panel)">{formatStat(active.y,yKey)}</text>
        </g>}
        {[...points].sort((a,b)=>Number(a.player.id===selectedId)-Number(b.player.id===selectedId)).map(({player,x,y})=>{
          const isActive=player.id===selectedId||player.id===hover, isPinned=pinned.includes(player.id);
          const color=dotColor(player,x,y),radius=radiusFor(player)+(isActive?1.5:0);
          const faded=dimmed(x,y,player.id)&&!isActive&&!isPinned;
          const ring=colorBy==='club'&&!player.personal?clubColors(player.club.split(' / ').at(-1)??player.club).secondary:'var(--stats-panel)';
          return <g key={player.id} role="button" tabIndex={0} aria-label={`${player.personal?'Your player: ':''}${player.name}, ${player.club}, ${metricLabel(xKey,per90)} ${formatStat(x)}, ${metricLabel(yKey,per90)} ${formatStat(y)}`} aria-pressed={player.id===selectedId} className="stats-plot-point" style={{transform:`translate(${sx(x)}px, ${sy(y)}px)`,opacity:faded?.18:1}} onClick={()=>onSelect(player.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(player.id);}}} onPointerEnter={e=>{if(e.pointerType==='mouse'&&!dragging)setHover(player.id);}} onPointerLeave={e=>{if(e.pointerType==='mouse')setHover(null);}} onFocus={()=>setHover(player.id)} onBlur={()=>setHover(null)}>
            <circle r={Math.max(11,radius+5)} fill="transparent" />
            {(isActive||isPinned)&&<circle r={radius+4} fill="none" stroke={color} strokeWidth="1.3" opacity=".6"/>}
            <circle r={radius} fill={player.personal?'var(--stats-panel)':color} fillOpacity={selectedId && !isActive && !isPinned && !player.personal ? .72 : .92} stroke={ring} strokeWidth={colorBy==='club'?1.2:1.5}/>
            {player.personal&&<path d={`M0 ${-radius-2} L${radius+2} 0 L0 ${radius+2} L${-radius-2} 0Z`} fill={color} stroke="var(--stats-panel)" strokeWidth="1.5"/>}
          </g>;
        })}
        {hover&&hover!==selectedId&&(()=>{const p=points.find(point=>point.player.id===hover);if(!p)return null;const radius=radiusFor(p.player)+1.5,color=dotColor(p.player,p.x,p.y);return <g pointerEvents="none" style={{transform:`translate(${sx(p.x)}px, ${sy(p.y)}px)`}}><circle r={radius+4} fill="none" stroke={color} strokeWidth="1.3" opacity=".6"/><circle r={radius} fill={p.player.personal?'var(--stats-panel)':color} fillOpacity=".92" stroke="var(--stats-panel)" strokeWidth="1.5"/></g>;})()}
        <g pointerEvents="none">{placedLabels.map(p=><text key={p.id} className="stats-plot-label" x={0} y={12*k} style={{transform:`translate(${p.x}px, ${p.y}px)`,opacity:p.dim?.25:1}} fontSize={12*k} fontWeight="750" fill="var(--stats-ink)" stroke="var(--stats-panel)" strokeWidth="3" paintOrder="stroke">{p.name}</text>)}</g>
        {badgeBoxes.map(b=>{
          const share=benchmarkPoints.length?Math.round(counts![b.q]/benchmarkPoints.length*100):0,isFocus=focus===b.q;
          return <g key={b.q} role="button" tabIndex={0} className={`stats-quadrant-badge${isFocus?' is-active':''}`} aria-pressed={isFocus} aria-label={`${names[b.q]}: ${counts![b.q]} players, ${share}% of the benchmark. ${isFocus?'Click to show everyone.':'Click to focus these players.'}`}
            onClick={()=>setFocus(f=>f===b.q?null:b.q)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setFocus(f=>f===b.q?null:b.q);}}}>
            <rect x={b.anchor==='end'?b.x-b.width:b.x} y={b.y} width={b.width} height={24*k} rx={12*k} fill={isFocus?QUADRANT_INK[b.q]:'var(--stats-panel)'} stroke={QUADRANT_INK[b.q]} strokeOpacity={isFocus?1:.55} strokeWidth={1.5} className="stats-badge-pill"/>
            <circle cx={(b.anchor==='end'?b.x-b.width:b.x)+13*k} cy={b.y+12*k} r={4.5*k} fill={isFocus?'var(--stats-panel)':QUADRANT_INK[b.q]}/>
            <text x={(b.anchor==='end'?b.x-b.width:b.x)+23*k} y={b.y+16.5*k} fontSize={11.5*k} fontWeight="750" fill={isFocus?'var(--stats-panel)':QUADRANT_INK[b.q]}>{names[b.q]}<tspan fill={isFocus?'var(--stats-panel)':'var(--stats-ink)'} fontWeight="800"> · {counts![b.q]}</tspan></text>
          </g>;
        })}
        {hasSplit&&onCustomSplit&&!compact&&<g role="slider" tabIndex={0} aria-label={`Quadrant split. ${metricLabel(xKey,per90)} ${formatStat(splitX,xKey)}, ${metricLabel(yKey,per90)} ${formatStat(splitY,yKey)}. Drag or use the arrow keys to move it.`} aria-valuetext={`${formatStat(splitX,xKey)}, ${formatStat(splitY,yKey)}`} className="stats-split-handle" transform={`translate(${qx} ${qy})`} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={nudgeSplit}>
          <title>Drag to move the quadrant split</title>
          <circle r={18} fill="transparent"/>
          <circle r={9*k} fill="var(--stats-panel)" stroke="var(--stats-ink)" strokeWidth="2"/>
          <path d={`M${-4*k} 0H${4*k}M0 ${-4*k}V${4*k}`} stroke="var(--stats-ink)" strokeWidth="2" strokeLinecap="round"/>
        </g>}
        <text x={margin.left+plotWidth/2} y={height-12} textAnchor="middle" fontSize={14*k} fontWeight="800" letterSpacing="-.2" fill="var(--stats-ink)">{metricLabel(xKey,per90)} →</text>
        <text transform={`translate(${16*k} ${margin.top+plotHeight/2}) rotate(-90)`} textAnchor="middle" fontSize={14*k} fontWeight="800" letterSpacing="-.2" fill="var(--stats-ink)">{metricLabel(yKey,per90)} →</text>
        {!points.length&&<text x={margin.left+plotWidth/2} y={margin.top+plotHeight/2} textAnchor="middle" fill="var(--stats-muted)" fontSize="12">No comparable players in this view</text>}
      </svg>
      {active&&!dragging&&<div className="stats-chart-tooltip" role="status" style={{left:Math.min(width-272,Math.max(8,sx(active.x)-130)),top:Math.max(0,Math.min(height-190,sy(active.y)-190)),borderTopColor:activeClub?.primary}}>
        <strong>{active.player.name}</strong>
        <span>{active.player.club} · {active.player.role} · {active.player.minutes.toLocaleString()} min</span>
        <div><span>{metricLabel(xKey,per90)}</span><b>{formatStat(active.x,xKey)}{!active.player.personal&&activeRankX!==null&&<em>{rankWording(activeRankX)}</em>}</b></div>
        <div><span>{metricLabel(yKey,per90)}</span><b>{formatStat(active.y,yKey)}{!active.player.personal&&activeRankY!==null&&<em>{rankWording(activeRankY)}</em>}</b></div>
        {activeQuadrant&&<p className="stats-tooltip-quadrant" style={{color:QUADRANT_INK[activeQuadrant]}}><i style={{background:QUADRANT_INK[activeQuadrant]}}/>{names[activeQuadrant]}</p>}
      </div>}
    </div>
    <div className="stats-chart-foot">
      <span><i className="stats-mean-key"/> {averages?(benchmarkPoints.length?`${split==='custom'?'Custom split':split==='p75'?'Split at the benchmark top 25%':`Split at the benchmark ${SPLIT_LABELS[split].toLowerCase()}`}${focus?` · focusing ${names[focus]}`:''}`:'No benchmark in view'):'Quadrants hidden'}{focus&&<button className="stats-text-button stats-foot-clear" onClick={()=>setFocus(null)}>Show everyone</button>}</span>
      <span>{fit&&<span className="stats-trend-key"><i/> Trend line</span>}{r===null?'Correlation unavailable':`Correlation r = ${r.toFixed(2)}`}</span>
    </div>
    {players.length>points.length&&<p className="stats-missing">{players.length-points.length} players omitted from the plot because an axis has missing data.</p>}
  </>;
}
