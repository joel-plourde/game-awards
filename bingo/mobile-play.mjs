import {winningLines} from './core.mjs';
const coord=i=>'BINGO'[i%5]+(1+Math.floor(i/5));
const key='awards-night:display:v1';
let prefs={};try{prefs=JSON.parse(localStorage.getItem(key))||{}}catch{}
let view=['list','board'].includes(prefs.view)?prefs.view:matchMedia('(max-width:780px)').matches?'list':'board';
let labels=prefs.labels==='coordinates'?'coordinates':'text', size=[0,1,2].includes(prefs.size)?prefs.size:1;
function remember(){try{localStorage.setItem(key,JSON.stringify({view,labels,size}))}catch{}}
function el(tag,cls,text){const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n}
export function playSurface(grid){
  const root=el('section','mobile-play');grid.before(root);
  let selected=0,identity,model;
  function render(card,marks,onMark){
    model=[card,marks,onMark];if(identity!==card){identity=card;selected=0}
    root.hidden=false;root.replaceChildren();root.dataset.size=size;
    grid.closest('.bingo-board').classList.add('use-play-surface');
    const lines=winningLines(marks),win=new Set(lines.flat());
    function button(text,fn,cls='',pressed){const b=el('button',cls,text);b.type='button';if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed));b.addEventListener('click',fn);return b}
    function change(fn,focus){fn();remember();render(...model);root.querySelector(focus)?.focus({preventScroll:true})}
    const count=marks.size-Number(card.free_space);
    const header=el('div','mp-head');header.append(el('p','mp-count',count+' of '+(25-Number(card.free_space))+' marked'+(lines.length?' · BINGO! '+lines.length+' line'+(lines.length===1?'':'s'):'')));
    const focus=document.getElementById('focus-mode');
    if(focus){const f=button('Focus mode',()=>focus.click(),'mp-focus');header.append(f)}
    root.append(header);
    const modes=el('div','mp-tabs');
    for(const v of ['list','board'])modes.append(button(v==='list'?'List':'Board',()=>change(()=>view=v,'.mp-'+v),'mp-'+v,view===v));
    root.append(modes);
    const options=el('div','mp-options');options.append(el('span','',view==='board'?'Tile labels':'Text size'));
    if(view==='board'){for(const v of ['text','coordinates'])options.append(button(v==='text'?'Text':'Coordinates',()=>change(()=>labels=v,'.mp-'+v),'mp-'+v,labels===v))}
    else for(const [d,t,c] of [[-1,'A−','less'],[1,'A+','more']]){const b=button(t,()=>change(()=>size+=d,'.mp-'+(size+d===0?'more':size+d===2?'less':c)),'mp-'+c);b.disabled=size+d<0||size+d>2;b.setAttribute('aria-label',d<0?'Decrease text size':'Increase text size');options.append(b)}
    root.append(options);
    const box=el('div','mp-'+view+'-cells');
    if(view==='board'){box.append(el('span',''));for(const letter of 'BINGO')box.append(el('b','mp-letter',letter))}
    const mark=i=>{onMark(i);root.querySelector(view==='list'?'[data-cell="'+i+'"]':'.mp-mark')?.focus({preventScroll:true})};
    card.cells.forEach((s,i)=>{
      if(view==='board' && i%5===0)box.append(el('small','mp-row',String(1+i/5)));
      const free=card.free_space&&i===12,word=free?'Free space':s||'Empty prediction',at=coord(i);
      const b=button('',()=>view==='list'?mark(i):change(()=>selected=i,'[data-cell="'+i+'"]'),'mp-cell',view==='list'?marks.has(i):selected===i);
      b.classList.toggle('mp-free',free);b.dataset.cell=i;b.disabled=free&&view==='list';b.classList.toggle('checked',marks.has(i));b.classList.toggle('line',win.has(i));b.classList.toggle('selected',view==='board'&&i===selected);
      b.setAttribute('aria-label',at+': '+word+(marks.has(i)?', marked':''));
      if(view==='list')b.append(el('small','mp-coordinate',at));
      b.append(el('span','mp-word',view==='board'&&labels==='coordinates'&&!free?at:word));
      if(marks.has(i)||view==='list')b.append(el('span','mp-check',marks.has(i)?'✓':''));
      box.append(b)
    });root.append(box);
    if(view==='board'){const detail=el('div','mp-detail'),free=card.free_space&&selected===12;
      detail.append(el('small','mp-coordinate',coord(selected)),el('strong','',free?'Free space':card.cells[selected]||'Empty prediction'));
      const b=button(free?'Automatically marked':marks.has(selected)?'Unmark square':'Mark square',()=>mark(selected),'mp-mark');b.disabled=free;detail.append(b);root.append(detail)}
  }
  function hide(){root.hidden=true;grid.closest('.bingo-board').classList.remove('use-play-surface')}
  hide();return {render,hide}
}
