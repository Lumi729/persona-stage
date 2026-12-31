import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {loadMeow,buildFittingRequest,picturePayload} from '../fitting.mjs';
import {cleanOutfit} from '../core.mjs';
test('outfit description survives wardrobe normalization',()=>{
 assert.equal(cleanOutfit({description:'白裙'}).description,'白裙');
});
test('only append the outfit after the original selection, never mutate inputs',()=>{
 const chosen=[{id:'b',text:'乙',selected:true},{id:'a',text:'甲',selected:true}];
 const copy=structuredClone(chosen);
 let seen;
 buildFittingRequest({buildTagRequest:(cfg,parts)=>{seen=parts;return {messages:[]}}},{},chosen,'','裙子',1,'梨');
 assert.deepEqual(seen.slice(0,-1),copy);
 assert.equal(seen.at(-1).text,'裙子');assert.deepEqual(chosen,copy);
});
test('installed Meow: exact body order and fixed prompt composition',{skip:!existsSync(new URL('../../meow/context.js',import.meta.url))},async()=>{
 const api=await loadMeow();
 const cfg={preset:'preset',url:'https://example.org/v1',model:'mock',secret_id:'test'};
 const parts=api.captureContext([{mes:'first',name:'A'},{mes:'second',name:'B'}],2,api.DEFAULT_RULES);
 parts.forEach(p=>p.selected=true);
 assert.equal(parts.length,2);
 for(const character_mode of [true,false]){
  const secondary={...cfg,character_mode};
  const normal=()=>JSON.stringify(api.buildTagRequest({...secondary,appearance:'people',original_context:''},parts,2));
  const before=normal();
  assert.equal(buildFittingRequest(api,secondary,parts,'people','',2,'A').body,before);
  const withOutfit=JSON.parse(buildFittingRequest(api,secondary,parts,'people','白裙',2,'A').body);
  const content=JSON.parse(withOutfit.messages[1].content);
  assert.equal(content.passages.pop().text,'白裙');
  withOutfit.messages[1].content=JSON.stringify(content);
  assert.equal(JSON.stringify(withOutfit),before);
  assert.equal(normal(),before);
 }
 const config={...api.DEFAULTS,seed:42,fixed_positive:'fixed',negative_prompt:'negative',extra_negative:'extra'};
 const scene={prompt:'tags',negative_prompt:'uc'};
 assert.deepEqual(picturePayload(api,scene,config,{}),api.buildRequest({...config,prompt:'tags',extra_negative:api.combine('extra','uc')}));
});
test('per-person appearance survives wardrobe save and reopen',()=>{
 const characters=[{name:'A',prompt:'green eyes',negative_prompt:'',x:.5,y:.5}];
 assert.deepEqual(cleanOutfit(cleanOutfit({characters})).characters,characters);
});
