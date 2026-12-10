import {winningLines} from './core.mjs';
const coord=i=>'BINGO'[i%5]+(1+Math.floor(i/5));
const key='awards-night:display:v1';
let prefs={};try{prefs=JSON.parse(localStorage.getItem(key))||{}}catch{}
let view=['list','board'].includes(prefs.view)?prefs.view:matchMedia('(max-width:780px)').matches?'list':'board';
const phone=matchMedia('(max-width:780px)').matches;
// Earlier versions also saved size 1 when only the view was changed.
let size=[-4,-3,-2,-1,0,1,2].includes(prefs.textSize)?prefs.textSize:
  [0,2].includes(prefs.size)?prefs.size:phone?-1:1;
function remember(){try{localStorage.setItem(key,JSON.stringify({view,textSize:size}))}catch{}}
function el(tag,cls,text){const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n}
export function playSurface(grid){
  const root=el('section','mobile-play');grid.before(root);
  const board=grid.closest('.bingo-board'),preview=el('div','mp-preview-tools');
  board.querySelector('.bingo-letters').before(preview);
  function hint(active){
    const banner=el('aside','mp-hint');
    banner.append(el('strong','',active?'Called it?':'Scout your squares.'),el('span','',active?'Tap a square to read the full prediction, then choose Mark square when it happens.':'Enter bingo mode to open predictions and mark your calls.'));
    return banner
  }
  function sizeControls(refresh){
    board.dataset.textStep=size;
    const bar=el('div','mp-options');bar.append(el('span','','Text size'));
    for(const [d,t,c] of [[-1,'A−','less'],[1,'A+','more']]){
      const btn=el('button','mp-'+c,t);btn.type='button';btn.disabled=size+d < -4 || size+d > 2;
      btn.setAttribute('aria-label',d<0?'Decrease text size':'Increase text size');
      btn.onclick=()=>{size+=d;remember();refresh();board.querySelector((preview.hidden?'.mobile-play ':'.mp-preview-tools ')+(size===-4?'.mp-more':size===2?'.mp-less':'.mp-'+c))?.focus({preventScroll:true})};
      bar.append(btn)
    }return bar
  }
  function showPreview(){hide();preview.hidden=false;preview.replaceChildren(sizeControls(showPreview),hint(false))}
  let model;
  const popup=el('dialog','prediction-popup');popup.setAttribute('aria-labelledby','prediction-title');document.body.append(popup);
  popup.addEventListener('click',e=>{if(e.target===popup)popup.close()});
  popup.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()});
  function render(card,marks,onMark){
    preview.hidden=true;model=[card,marks,onMark];if(grid.id==='play-grid'){document.body.classList.toggle('focus',view==='board');document.getElementById('exit-focus').hidden=view!=='board'}
    root.hidden=false;root.replaceChildren();root.dataset.size=size;
    grid.closest('.bingo-board').classList.add('use-play-surface');
    const lines=winningLines(marks),win=new Set(lines.flat());
    function button(text,fn,cls='',pressed){const b=el('button',cls,text);b.type='button';if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed));b.addEventListener('click',fn);return b}
    function change(fn,focus){fn();remember();render(...model);root.querySelector(focus)?.focus({preventScroll:true})}
    const count=marks.size-Number(card.free_space);
    const header=el('div','mp-head');header.append(el('p','mp-count',count+' of '+(25-Number(card.free_space))+' marked'+(lines.length?' · BINGO! '+lines.length+' line'+(lines.length===1?'':'s'):'')));
    root.append(header);
    const modes=el('div','mp-tabs');
    for(const v of ['list','board'])modes.append(button(v==='list'?'List':'Focus',()=>change(()=>view=v,'.mp-'+v),'mp-'+v,view===v));
    root.append(modes);
    root.append(sizeControls(()=>render(...model)),hint(true));
    const box=el('div','mp-'+view+'-cells');
    if(view==='board'){box.append(el('span',''));for(const letter of 'BINGO')box.append(el('b','mp-letter',letter))}
    function inspect(i){
      const free=card.free_space&&i===12;
      const face=el('article','prediction-face');
      const brand=el('div','prediction-brand'),logo=el('img','aw-wings');
      logo.src=new URL('./awards-wings.svg',import.meta.url).href;logo.alt='';
      brand.append(logo,el('span','','THE GAME AWARDS / 2026'));
      const title=el('h2','',free?'Free space':card.cells[i]||'Empty prediction');title.id='prediction-title';
      const close=button('Close',()=>popup.close(),'button subtle');
      face.append(brand,el('p','prediction-meta',card.title+' · '+coord(i)),title);
      if(free)face.append(el('p','','Automatically marked'));
      else face.append(button(marks.has(i)?'Unmark square':'Mark square',()=>{popup.close();onMark(i);root.querySelector('[data-cell="'+i+'"]')?.focus({preventScroll:true})},'button primary'));
      face.append(close);popup.replaceChildren(face);popup.showModal();close.focus({preventScroll:true})
    }
    card.cells.forEach((s,i)=>{
      if(view==='board' && i%5===0)box.append(el('small','mp-row',String(1+i/5)));
      const free=card.free_space&&i===12,word=free?'Free space':s||'Empty prediction',at=coord(i);
      const b=button('',()=>inspect(i),'mp-cell');b.setAttribute('aria-haspopup','dialog');
      b.dataset.cell=i;b.classList.toggle('checked',marks.has(i));b.classList.toggle('line',win.has(i));
      b.setAttribute('aria-label',at+': '+word+(marks.has(i)?', marked':''));
      if(view==='list')b.append(el('small','mp-coordinate',at));
      b.append(el('span','mp-word',word));
      if(marks.has(i)||view==='list')b.append(el('span','mp-check',marks.has(i)?'✓':''));
      box.append(b)
    });root.append(box);

  }
  function hide(){preview.hidden=true;root.hidden=true;grid.closest('.bingo-board').classList.remove('use-play-surface')}
  hide();return {render,hide,showPreview,leaveFocus(){view='list';remember();render(...model);root.querySelector('.mp-list')?.focus()}}
}
