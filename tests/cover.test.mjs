import test from 'node:test';
import assert from 'node:assert/strict';
import {setHallPhoto} from '../album.mjs';
import {pairKey} from '../rooms.mjs';
function fixture(){
 const members=['char/b','a'],key=pairKey(members);
 const old={photo:'old',jointFrame:'frame',relation:'恋人',line:'初遇'};
 const room={duo:true,title:'春',pairs:{[key]:old,other:{photo:'untouched'}}};
 const data=[{type:'moment',id:'m',illustrations:['art']}],files=new Map([['art','pixels'],['old','past']]);
 const options={room,members,itemId:'m',asset:'art',settings:{pairAlbums:{[key]:data}},save(){},valid:()=>true,
 readAsset:async id=>files.get(id),storeAsset:async blob=>{files.set('copy',blob);return 'copy'},deleteAsset:async id=>files.delete(id)};
 return {options,room,key,old,data,files};
}
test('cover retains original upload, frame and nameplate; deleting source leaves independent copy',async()=>{
 const {options,room,key,old,data,files}=fixture();
 assert.equal(await setHallPhoto(options),true);
 assert.deepEqual(room.pairs[key],{...old,photo:'copy',joint:true,sourceIllustration:'art'});
 assert.equal(data[0].asset,'old');assert.equal(room.pairs.other.photo,'untouched');
 assert.equal(await setHallPhoto({...options,members:[...options.members].reverse(),storeAsset:async()=>assert.fail()}),false);
 files.delete('art');assert.equal(files.get(room.pairs[key].photo),'pixels');
});
test('no write on missing original, switched pair or failed storage',async()=>{
 const {options,room,key,old,data,files}=fixture();
 await assert.rejects(setHallPhoto({...options,readAsset:async()=>null}));
 await assert.rejects(setHallPhoto({...options,members:['other','char/b']}));
 await assert.rejects(setHallPhoto({...options,storeAsset:async()=>{throw Error()}}));
 await assert.rejects(setHallPhoto({...options,save:()=>{throw Error()}}));
 assert.equal(room.pairs[key],old);assert.equal(data.length,1);assert.ok(!files.has('copy'));
});
test('late result discarded after gallery switch',async()=>{
 const {options,room,key,old,files}=fixture();
 const store=options.storeAsset;
 options.storeAsset=async b=>{options.valid=()=>false;return store(b)};
 await assert.rejects(setHallPhoto({...options,valid:()=>options.valid()}));
 assert.equal(room.pairs[key],old);assert.ok(!files.has('copy'));
});
test('album cover preserves caption and date without duplicating previous album photos',async()=>{
 const {options,room,key,data,files}=fixture();
 const photo={type:'photo',id:'p',asset:'upload',date:'2026-05-20',text:'海边'};
 data.push({...photo});files.set('upload','beach');
 const use={...options,itemId:'p',asset:'upload'};
 await assert.rejects(setHallPhoto({...use,itemId:'m'}));
 assert.equal(await setHallPhoto(use),true);
 assert.deepEqual(data.find(x=>x.id==='p'),photo);
 assert.equal(files.get(room.pairs[key].photo),'beach');
 assert.equal(room.pairs[key].joint,true);
 assert.equal(await setHallPhoto({...options,storeAsset:async b=>{files.set('second',b);return 'second'}}),false);
 assert.equal(files.has('copy'),false);assert.equal(files.get('upload'),'beach');
 assert.equal(data.filter(x=>x.type==='photo').length,2);
});
