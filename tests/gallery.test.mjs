import test from 'node:test';
import assert from 'node:assert/strict';
import {neighbors} from '../gallery.mjs';
test('empty and single gallery',()=>{
 assert.deepEqual(neighbors([],0),[]);
 assert.deepEqual(neighbors(['a'],0),[{slot:0,id:'a'}]);
});
test('cycling preserves adjacent portraits and bounded frame count',()=>{
 for(const n of [2,3,6,1000]){
  const ids=Array.from({length:n},(_,i)=>String(i));
  for(const i of [0,1,n-1]){
   const cards=neighbors(ids,i);
   assert.equal(cards.length,5);
   assert.equal(cards[2].id,ids[i]);
   for(const step of [-1,1]){
    const next=neighbors(ids,(i+n+step)%n);
    for(const j of [1,2,3])assert.equal(next[j].id,cards[j+step].id);
   }
  }
 }
});
import {exhibition,relocate} from '../gallery.mjs';
test('default includes new people, custom order skips missing and duplicate ids without adding others',()=>{
 const all=['a','b','c'];
 assert.deepEqual(exhibition(all),all);
 assert.deepEqual(exhibition(all,['b','d','b','a']),['b','a']);
 assert.deepEqual(exhibition(all,[]),[]);
});
test('moving works both directions without changing the saved order, then wraps',()=>{
 const saved=['a','b','c'];
 const draft=relocate(saved,'c',0);
 assert.deepEqual(draft,['c','a','b']);
 assert.deepEqual(relocate(draft,'c',2),saved);
 assert.equal(neighbors(draft,2)[3].id,'c');
 assert.equal(saved[0],'a');
});
import {bindSort} from '../gallery.mjs';
test('quick scroll, long hold, edge scroll and cancelled drag',async t=>{
 const handlers={},drops=[];
 let frame;
 const old=[globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame];
 globalThis.requestAnimationFrame=fn=>{frame=fn;return 1};
 globalThis.cancelAnimationFrame=()=>{frame=null};
 t.after(()=>{[globalThis.requestAnimationFrame,globalThis.cancelAnimationFrame]=old});
 const rows=['a','b','c','d'].map((id,i)=>({
    dataset:{id},isConnected:true,style:{removeProperty(){}},
    classList:{add(){},remove(){}},closest(s){return s==='.sortable'?this:null},
    getBoundingClientRect:()=>({top:i*50,height:50})
 }));
 const list={scrollTop:0,clientHeight:100,scrollHeight:200,
    getBoundingClientRect:()=>({top:0,bottom:100,height:100}),
    querySelectorAll:()=>rows,addEventListener:(k,f)=>handlers[k]=f};
 bindSort(list,(...pair)=>drops.push(pair));
 const evt=y=>({target:rows[0],touches:[{identifier:1,clientX:0,clientY:y}],cancelable:true,preventDefault(){this.prevented=true}});
 handlers.touchstart(evt(25));const swipe=evt(80);handlers.touchmove(swipe);handlers.touchend(swipe);
 assert.equal(swipe.prevented,undefined);assert.deepEqual(drops,[]);
 handlers.touchstart(evt(25));await new Promise(r=>setTimeout(r,430));
 const drag=evt(99);handlers.touchmove(drag);assert.ok(drag.prevented);
 for(let i=0;i<20;i++)frame();
 assert.equal(list.scrollTop,100);handlers.touchend(drag);
 assert.deepEqual(drops,[['a','d']]);assert.equal(frame,null);
 list.scrollTop=0;handlers.touchstart(evt(25));await new Promise(r=>setTimeout(r,430));
 handlers.touchmove(evt(90));list.ontouchcancel();assert.equal(drops.length,1);assert.equal(frame,null);
});
import {roomsFor,worksFor} from '../rooms.mjs';
test('first hall keeps previous selection, other halls have independent orders',()=>{
 const settings={galleryOrder:['b','a']},all=['a','b','c'];
 const rooms=roomsFor(settings);
 rooms.push({key:'second',order:['c'],art:[]});
 assert.deepEqual(worksFor(all,rooms[0]),[['b'],['a']]);
 assert.deepEqual(worksFor(all,roomsFor(JSON.parse(JSON.stringify(settings)))[1]),[['c']]);
 assert.deepEqual(worksFor(all,roomsFor({galleryOrder:[]})[0]),[]);
 assert.deepEqual(worksFor(all,roomsFor({})[0]),[['a'],['b'],['c']]);
});
test('pairs stay together across missing portraits and unpaired entries wait',()=>{
 const room={duo:true,order:['a','b','c','d','e']};
 assert.deepEqual(worksFor(['a','b','c','d','e'],room),[['a','b'],['c','d']]);
 assert.deepEqual(worksFor(['b','c','d','e'],room),[['c','d']]);
 assert.deepEqual(worksFor(['a','c','e'],room),[]);
});
import {pairKey,characterList,portraitUrl} from '../rooms.mjs';
test('pair artwork follows both members regardless of side, not a slot',()=>{
 assert.equal(pairKey(['a','char/b']),pairKey(['char/b','a']));
 assert.notEqual(pairKey(['a','char/b']),pairKey(['a','b']));
 assert.notEqual(pairKey(['a,b','c']),pairKey(['a','b,c']));
});
test('character and persona with the same file name stay independent',()=>{
 const chars=characterList([{avatar:'b.png',name:'Bob'},{avatar:'none'},null]);
 assert.equal(chars.get('char/b.png').name,'Bob');
 assert.equal(chars.size,1);
 const all=['b.png',...chars.keys()];
 assert.deepEqual(worksFor(all,{duo:true,order:all}),[all]);
 assert.deepEqual(worksFor(all,{duo:false,order:all}),[['b.png']]);
 assert.equal(portraitUrl('char/b #1.png'),'/characters/b%20%231.png');
 assert.equal(portraitUrl('b.png'),'/User%20Avatars/b.png');
});
