import test from 'node:test';
import assert from 'node:assert/strict';
import {shelfPairs} from '../gallery.mjs';
import {chatFiles} from '../album.mjs';
test('only current hall pairs appear, keeping the focused outfit and distinct characters',()=>{
 const groups=new Map([['one',['u','char/a.png']],['two',['u','char/b.png']],['three',['u','char/a.png']]]);
 assert.deepEqual(shelfPairs(groups,'three').map(p=>p.id),['three','two']);
 assert.deepEqual(shelfPairs(new Map(),'one'),[]);
});
test('list chats by exact avatar, without active chat or stale letter data',async()=>{
 const c={characters:[{name:'A',avatar:'old.png',chat:'old'},{name:'A',avatar:'new.png'}],characterId:0,getRequestHeaders:()=>({})};
 const files=await chatFiles(c,'new.png',async(url,init)=>{
  assert.equal(url,'/api/characters/chats');
  assert.deepEqual(JSON.parse(init.body),{avatar_url:'new.png',simple:true});
  return Response.json([{file_name:'new.jsonl'},{file_name:'other.jsonl'}]);
 });
 assert.deepEqual(files,['other','new']);
 await assert.rejects(chatFiles(c,'missing.png',assert.fail));
 await assert.rejects(chatFiles(c,'new.png',async()=>Response.json({error:true})));
 assert.deepEqual(await chatFiles(c,'new.png',async()=>Response.json([])),[]);
});
