import {winningLines} from './core.mjs';
const coord=i=>'BINGO'[i%5]+(1+Math.floor(i/5));
const key='awards-night:display:v2', legacyKey='awards-night:display:v1';
const minSize=-4,maxSize=2;
const phone=matchMedia('(max-width:780px)').matches,defaultSize=phone?-1:1;
function readPrefs(key){try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}}
const prefs=readPrefs(key),legacy=readPrefs(legacyKey);
const validSize=value=>Number.isInteger(value)&&value>=minSize&&value<=maxSize;
const savedView=prefs.view??legacy.view;
let view=['list','board'].includes(savedView)?savedView:phone?'list':'board';
// Rebase legacy values below the current default without losing the preferred view.
const legacySize=legacy.textSize??([0,2].includes(legacy.size)?legacy.size:undefined);
let size=validSize(prefs.textSize)?prefs.textSize:validSize(legacySize)&&legacySize>=defaultSize?legacySize:defaultSize;
let mobileFocusSize=validSize(prefs.mobileFocusSize)?prefs.mobileFocusSize:-1;
function remember(){try{localStorage.setItem(key,JSON.stringify({view,textSize:size,mobileFocusSize}))}catch{}}
function el(tag,cls,text){const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n}
export function playSurface(grid){
  const root=el('section','mobile-play');grid.before(root);
  const board=grid.closest('.bingo-board'),preview=el('div','mp-preview-grid');
  grid.before(preview);
  preview.setAttribute('aria-hidden','true');
  const measure=()=>{for(const window of root.querySelectorAll('.mp-word-window'))window.classList.toggle('mp-overflow',window.scrollHeight>window.clientHeight+1);};
  if(typeof ResizeObserver==='function')new ResizeObserver(measure).observe(root);
  const banner=el('aside','mp-hint'),hintIcon=el('span','mp-hint-icon');
  hintIcon.setAttribute('aria-hidden','true');
  const hintTitle=el('strong',''),hintText=el('span','');
  const hintCopy=el('div','mp-hint-copy');hintCopy.append(hintTitle,hintText);
  banner.append(hintIcon,hintCopy);board.prepend(banner);
  function hint(active){
    const glyph=active?'M10.5 3h3M12 1.5v3M3 9V5a2 2 0 0 1 2-2h2m-4 12v4a2 2 0 0 0 2 2h4m6 0h4a2 2 0 0 0 2-2v-4M21 9V5a2 2 0 0 0-2-2h-2M8 12l3 3 5-5':'M3 4h17v16H3zM3 9h17M3 14h17M8.5 4v16M14.5 4v16M16 6.5l1 1 1.5-1.5';
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.45');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');path.setAttribute('d',glyph);svg.append(path);hintIcon.replaceChildren(svg);
    hintTitle.textContent=active?'Tap a prediction':'Get ready to play';
    hintText.textContent=active?'Read the full prediction, then choose Mark square when it happens.':'Enter Bingo mode to tap a square, read the full prediction, and mark it when it happens.';
    banner.hidden=false;
  }
  function sizeControls(refresh,compact=false){
    const shown=compact?mobileFocusSize:size;
    board.dataset.textStep=shown;
    const bar=el('div','mp-options');bar.append(el('span','','Text size · '+(shown===(compact?-1:defaultSize)?'Default':shown===minSize?'Smallest':shown===maxSize?'Largest':(shown>0?'+':'')+shown)));
    function changeSize(next,focusClass){
      if(compact)mobileFocusSize=next;else size=next;
      remember();refresh();
      root.querySelector('.mp-'+focusClass)?.focus({preventScroll:true});
    }
    for(const [d,t,c] of [[-1,'A−','less'],[1,'A+','more']]){
      const btn=el('button','mp-'+c,t);btn.type='button';btn.disabled=!validSize(shown+d);
      btn.setAttribute('aria-label',d<0?'Decrease text size':'Increase text size');
      btn.onclick=()=>{const next=shown+d;if(validSize(next))changeSize(next,next===minSize?'more':next===maxSize?'less':c)};
      bar.append(btn)
    }
    const reset=el('button','mp-reset-size','Default');
    reset.type='button';reset.setAttribute('aria-label','Reset text size to default');
    reset.onclick=()=>changeSize(compact?-1:defaultSize,'reset-size');bar.append(reset);
    return bar
  }
  function showPreview(card){
    hide();hint(false);preview.hidden=false;board.classList.add('mp-number-preview');
    preview.replaceChildren(...Array.from({length:25},(_,i)=>{
      const free=card.free_space&&i===12;
      const tile=el('span','mp-preview-tile'+(free?' mp-preview-free':''),free?'FREE':coord(i));
      tile.style.setProperty('--sweep-delay',i*42+'ms');
      return tile;
    }));
  }
  let model;
  const popup=el('dialog','prediction-popup');popup.setAttribute('aria-labelledby','prediction-title');document.body.append(popup);
  popup.addEventListener('click',e=>{if(e.target===popup)popup.close()});
  popup.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()});
  function render(card,marks,onMark){
    preview.hidden=true;board.classList.remove('mp-number-preview');model=[card,marks,onMark];if(grid.id==='play-grid')document.body.classList.toggle('focus',view==='board');
    const compact=phone&&view==='board';
    root.hidden=false;root.replaceChildren();root.dataset.size=compact?mobileFocusSize:size;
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
    hint(true);root.append(sizeControls(()=>render(...model),compact));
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
      const text=el('span','mp-word',word);
      if(compact){const viewport=el('span','mp-word-window');viewport.append(text);b.append(viewport);}else b.append(text);
      if(marks.has(i)||view==='list')b.append(el('span','mp-check',marks.has(i)?'✓':''));
      box.append(b)
    });root.append(box);
    if(compact)requestAnimationFrame(measure);

  }
  function hide(){banner.hidden=true;preview.hidden=true;board.classList.remove('mp-number-preview');root.hidden=true;grid.closest('.bingo-board').classList.remove('use-play-surface')}
  hide();return {render,hide,showPreview,leaveFocus(){if(!model||root.hidden||view!=='board')return;view='list';remember();render(...model);root.querySelector('.mp-list')?.focus()}}
}
