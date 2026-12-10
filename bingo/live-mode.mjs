import {CENTRE,safeMarks,winningLines} from './core.mjs';

export const liveDesktop='(min-width: 781px)';
const limit=3;
const coord=i=>'BINGO'[i%5]+(Math.floor(i/5)+1);
const make=(tag,className,text)=>{const n=document.createElement(tag);if(className)n.className=className;if(text!==undefined)n.textContent=text;return n;};

export function selectBoards(cards,selection){
  if(cards.length<=limit)return cards.map(card=>card.id);
  const valid=new Set(cards.map(card=>card.id));
  const kept=(selection??[]).filter(id=>valid.has(id));
  return (kept.length?kept:cards.slice(0,limit).map(card=>card.id)).slice(0,limit);
}

export function scores(card,previous){
  const marks=safeMarks(card.marks,card);
  const lines=winningLines(marks);
  const pulse=previous?.version===card.version
    ? [...marks].filter(i=>!previous.marks.has(i)&&!(card.free_space&&i===CENTRE))
    : [];
  return {version:card.version,marks,lines,winning:new Set(lines.flat()),pulse};
}

export function liveBoard({panel,picker,boards,status,request,storageKey}){
  let on=false,generation=0,clock=0,loading=false,catalog=[],picked=[],viewKey='',pickerKey='';
  const views=new Map();
  function writeSelection(){try{localStorage.setItem(storageKey(),JSON.stringify(picked));}catch{}}
  function readSelection(){try{const ids=JSON.parse(localStorage.getItem(storageKey()));return Array.isArray(ids)?ids.filter(x=>typeof x==='string').slice(0,limit):[];}catch{return [];}}
  function renderPicker(){
    const key=JSON.stringify([catalog.map(c=>[c.id,c.title]),picked]);
    if(key===pickerKey)return;pickerKey=key;
    const prior=document.activeElement?.dataset?.livePick;
    picker.replaceChildren();
    picker.hidden=catalog.length<=limit;
    if(picker.hidden)return;
    picker.append(make('legend','',`Choose up to 3 cards · ${picked.length} selected`));
    for(const c of catalog){
      const label=make('label','live-pick'),input=make('input');
      input.type='checkbox';input.dataset.livePick=c.id;input.checked=picked.includes(c.id);
      input.disabled=!input.checked&&picked.length>=limit||input.checked&&picked.length===1;
      input.addEventListener('change',()=>{
        if(input.checked&&picked.length<limit)picked=[...picked,c.id];
        else if(!input.checked&&picked.length>1)picked=picked.filter(id=>id!==c.id);
        writeSelection();render();
      });
      label.append(input,make('span','',c.title));picker.append(label);
      if(prior===c.id&&!input.disabled)input.focus({preventScroll:true});
    }
  }
  function newView(card){
    const root=make('article','live-card'),header=make('header','live-card-head');
    const heading=make('h3','live-name'),author=make('p','live-author'),stats=make('p','live-stats');
    const grid=make('div','live-grid'),tiles=[];
    for(let i=0;i<25;i++){const tile=make('span','live-tile');tile.dataset.index=i;tiles.push(tile);grid.append(tile);}
    header.append(heading,author,stats);root.append(header,grid);
    return {root,heading,author,stats,tiles,last:null};
  }
  function render(){
    renderPicker();
    const selected=picked.map(id=>catalog.find(c=>c.id===id)).filter(Boolean);
    const nextKey=JSON.stringify(selected.map(c=>c.id));
    for(const id of views.keys())if(!picked.includes(id))views.delete(id);
    const elements=[];
    for(const card of selected){
      let v=views.get(card.id);
      if(!v){v=newView(card);views.set(card.id,v);}
      elements.push(v.root);
      const score=scores(card,v.last);
      if(v.heading.textContent!==card.title)v.heading.textContent=card.title;
      if(v.author.textContent!==card.creator)v.author.textContent=card.creator;
      const total=card.free_space?24:25,n=score.marks.size-Number(card.free_space);
      const summary=`${n}/${total} marked · ${score.lines.length} bingo ${score.lines.length===1?'line':'lines'}`;
      if(v.stats.textContent!==summary)v.stats.textContent=summary;
      v.tiles.forEach((tile,i)=>{
        const free=card.free_space&&i===CENTRE,label=free?'FREE':coord(i),mark=score.marks.has(i),win=score.winning.has(i);
        if(tile.textContent!==label)tile.textContent=label;
        tile.classList.toggle('is-free',free);tile.classList.toggle('is-marked',mark);tile.classList.toggle('is-winning',win);
        const accessible=label+(win?', winning line':mark?', marked':'');
        if(tile.getAttribute('aria-label')!==accessible)tile.setAttribute('aria-label',accessible);
        if(!mark)tile.classList.remove('live-hit');
        if(score.pulse.includes(i)){
          tile.classList.remove('live-hit');void tile.offsetWidth;tile.classList.add('live-hit');
          tile.addEventListener('animationend',()=>tile.classList.remove('live-hit'),{once:true});
        }
      });
      v.last=score;
    }
    if(nextKey!==viewKey){boards.replaceChildren(...elements);boards.dataset.count=selected.length;viewKey=nextKey;}
    panel.classList.toggle('no-live-cards',!selected.length);
  }
  async function poll(){
    if(!on||document.hidden||loading)return;
    const run=generation;loading=true;
    try{
      const result=await request();
      if(!on||run!==generation)return;
      if(!Array.isArray(result.cards))throw Error('Missing live scores');
      catalog=result.cards;const next=selectBoards(catalog,picked);
      if(JSON.stringify(next)!==JSON.stringify(picked)){picked=next;writeSelection();}
      render();
      const nextStatus=catalog.length?'Live · Refreshes every 5 seconds':'No saved cards in this room yet.';
      if(status.textContent!==nextStatus)status.textContent=nextStatus;
      status.classList.remove('live-error');
    }catch{
      if(on&&run===generation){status.textContent=catalog.length?'Connection lost · showing the last received scores':'Live scores are temporarily unavailable.';status.classList.add('live-error');}
    }finally{loading=false;if(on&&run!==generation&&!document.hidden)void poll();}
  }
  function stopClock(){if(clock){clearInterval(clock);clock=0;}}
  function visibility(){
    stopClock();
    if(on&&!document.hidden){void poll();clock=setInterval(poll,5000);}
  }
  document.addEventListener('visibilitychange',visibility);
  function open(){
    if(on)return;on=true;generation++;picked=readSelection();
    status.textContent='Connecting to the score feed…';status.classList.remove('live-error');
    visibility();
  }
  function close(){
    if(!on)return;on=false;generation++;stopClock();views.clear();catalog=[];picked=[];
    viewKey='';pickerKey='';boards.replaceChildren();picker.replaceChildren();
  }
  return {open,close};
}
