import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanWardrobe} from '../core.mjs';
import {outfitRecord,setOutfitTags} from '../closet-art.mjs';
import {saveScene} from '../art-view.mjs';

test('wardrobe saves per-picture edits without changing original captions or other outfits',()=>{
 const w=cleanWardrobe({active:'a',outfits:[{id:'a',image:'first',positive:'white',art:{original:{prompt:'white'},payload:{seed:42,model:'m',token:'bad'},memory:'morning'}},{id:'b',image:'second',positive:'black'}]});
 const view={illustrations:['first','second'],artHistory:w.outfits.map(outfitRecord)};
 const scene={title:'spring',prompt:'green',negative_prompt:'fog',characters:[{name:'u',prompt:'red hair',negative_prompt:'hat',x:0,y:.55}]};
 setOutfitTags(w,saveScene(view,'first',scene));
 const copy=cleanWardrobe(JSON.parse(JSON.stringify(w)));
 const row=outfitRecord(copy.outfits[0]);
 assert.equal(row.original.prompt,'white');
 assert.deepEqual(row.payload,{seed:42,model:'m'});
 assert.deepEqual(row.scene,{...scene,full_prompt:false});
 assert.equal(copy.outfits[1].positive,'black');assert.equal(copy.active,'a');
 assert.equal(row.memory,'morning');
});
test('refuse to save to a replaced image even if outfit still exists',()=>{
 const w=cleanWardrobe({outfits:[{id:'a',image:'first',positive:'blue'}]});
 const row=outfitRecord(w.outfits[0]);row.scene.prompt='green';
 w.outfits[0].image='other';
 assert.throws(()=>setOutfitTags(w,row),/变化/);
 assert.equal(w.outfits[0].positive,'blue');
});

import {addVersion,removeVersion,selectVersion,cleanOutfit} from '../core.mjs';
test('versions stay together, wear swaps captions and deleting the active picture promotes another',()=>{
 const a=cleanOutfit({id:'dress',name:'春',image:'a',positive:'blue',art:{payload:{seed:42}}});
 addVersion(a,{image:'b',positive:'gold',art:{payload:{seed:67}}});
 addVersion(a,{image:'c',positive:'red'});
 const w=cleanWardrobe(JSON.parse(JSON.stringify({active:'dress',outfits:[a]})));
 assert.equal(w.outfits.length,1);
 const o=w.outfits[0];assert.equal(o.image,'a');
 const row=outfitRecord(o.versions[0]);row.scene.prompt='yellow';setOutfitTags(w,row);
 assert.equal(o.positive,'blue');
 selectVersion(o,'b');assert.equal(o.positive,'yellow');assert.equal(o.art.payload.seed,67);
 assert.equal(o.versions[0].art.payload.seed,42);assert.equal(o.name,'春');
 removeVersion(o,'c');assert.equal(o.image,'b');
 removeVersion(o,'b');assert.equal(o.image,'a');assert.equal(o.positive,'blue');
 removeVersion(o,'a');assert.equal(o.image,'');assert.equal(o.positive,'blue');
 assert.equal(o.name,'春');assert.equal(o.versions.length,0);
 addVersion(o,{image:'d',positive:'white'});assert.equal(o.image,'d');assert.equal(o.id,'dress');
});
