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
