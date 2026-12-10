import test from 'node:test';
import assert from 'node:assert/strict';
import {liveBoard,scores,selectBoards} from '../live-mode.mjs';

const cards=Array.from({length:4},(_,i)=>({id:String(i),title:`Card ${i}`,creator:'Demo',version:1,free_space:true,marks:[],cells:['PRIVATE PREDICTION']}));
test('selection shows all up to three and restores valid choices in larger rooms',()=>{
  assert.deepEqual(selectBoards(cards,[]),['0','1','2']);
  assert.deepEqual(selectBoards(cards,['3','2','1']),['3','2','1']);
  assert.deepEqual(selectBoards(cards.slice(0,2),['0']),['0','1']);
  assert.deepEqual(selectBoards(cards,['deleted']),['0','1','2']);
});
test('score pulse is new marks only, excluding FREE or changed card versions',()=>{
  const start=scores(cards[0]);const next=scores({...cards[0],marks:[0,1,2,3,4]},start);
  assert.equal(next.lines.length,1);assert.equal(next.marks.size,6);assert.deepEqual(next.pulse,[0,1,2,3,4]);
  assert.deepEqual(scores({...cards[0],marks:[0,1,2,3,4]},next).pulse,[]);
  assert.deepEqual(scores({...cards[0],version:2,marks:[4]},next).pulse,[]);
});
class El{
  constructor(){
    this.children=[];this.dataset={};this.attrs={};this.classes=new Set();
    this.classList={remove:x=>this.classes.delete(x),add:x=>this.classes.add(x),toggle:(x,y)=>y?this.classes.add(x):this.classes.delete(x)};
  }
  append(...v){this.children.push(...v)}
  replaceChildren(...v){this.children=v}
  setAttribute(k,v){this.attrs[k]=v}
  getAttribute(k){return this.attrs[k]}
  addEventListener(k,f){this[k]=f}
}
test('Live renders only results and polls once per interval while visible',async()=>{
  const originals={document:globalThis.document,setInterval:globalThis.setInterval,clearInterval:globalThis.clearInterval};
  const doc={hidden:false,createElement:()=>new El,addEventListener:(e,f)=>doc[e]=f};
  let tick,interval,cleared=0,requests=0,returned=cards;
  Object.assign(globalThis,{document:doc,setInterval:(fn,ms)=>{tick=fn;interval=ms;return 1},clearInterval:()=>cleared++});
  const panel=new El,picker=new El,boards=new El,status=new El;
  try{
    const view=liveBoard({panel,picker,boards,status,request:async()=>{requests++;return {cards:returned};},storageKey:()=>''});
    view.open();await Promise.resolve();await Promise.resolve();
    assert.equal(boards.children.length,3);
    assert.match(JSON.stringify(boards),/B1/);
    assert.doesNotMatch(JSON.stringify(boards),/PRIVATE PREDICTION/);
    assert.equal(interval,5000);assert.equal(requests,1);
    returned=[{...cards[0],marks:[0]},...cards.slice(1)];await tick();
    const first=boards.children[0].children[1].children[0];assert.equal(first.classes.has("live-hit"),true);assert.equal(first.classes.has("is-marked"),true);
    first.animationend();await tick();assert.equal(first.classes.has("live-hit"),false);
    doc.hidden=true;doc.visibilitychange();const n=requests;await tick();assert.equal(requests,n);assert.ok(cleared>=1);
    view.close();assert.equal(boards.children.length,0);
  } finally{Object.assign(globalThis,originals);}
});
