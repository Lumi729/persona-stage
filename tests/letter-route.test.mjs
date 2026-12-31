import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {addresses,withLetterChat,nativeLetter} from '../letter-route.mjs';

const route={user:'u',avatar:'b',chat:'archive',book:'book',name:'album'};
test('book resolves both identities and archive',()=>{
 assert.deepEqual(addresses({albumShelf:{'["char/b","u"]':[{id:'book',chat:'archive',name:'album'}]}}),[route]);
});
function fixture(t){
 const characters=[{avatar:'a',chat:'home'},{avatar:'b',chat:'old'}];
 let index=0,user='original';
 const warnings=[];
 t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>[{file_name:'archive.jsonl'}]}));
 const getContext=()=>({characters,characterId:index,chatId:characters[index].chat,powerUserSettings:{personas:{u:'U'}},
  getRequestHeaders:()=>({}),selectCharacterById:async i=>{index=i;user='auto'},
  openCharacterChat:async chat=>{characters[index].chat=chat;user='bound'}});
 return {route,getContext,active:()=>user,setPersona:async u=>{user=u},notify:m=>warnings.push(m),warnings};
}
for(const fail of [false,true])test('restore character, last chat and persona, failure='+fail,async t=>{
 const f=fixture(t);
 const result=withLetterChat(f,async(c,valid)=>{
  assert.ok(valid());assert.equal(c.chatId,'archive');assert.equal(f.active(),'u');
  if(fail)throw Error('offline');
  return 'letter';
 });
 if(fail)await assert.rejects(result,/offline/);else assert.equal(await result,'letter');
 assert.equal(f.getContext().characterId,0);assert.equal(f.active(),'original');
 assert.equal(f.getContext().characters[1].chat,'old');assert.deepEqual(f.warnings,[]);
});
test('missing archive and drafts block switching',async t=>{
 const f=fixture(t);
 await assert.rejects(withLetterChat({...f,route:{...route,chat:'missing'}},assert.fail),/存档/);
 globalThis.document={querySelector:()=>({value:'draft'})};
 try{await assert.rejects(withLetterChat(f,assert.fail),/草稿/)}finally{delete globalThis.document}
 assert.equal(f.getContext().characterId,0);
});
test('respect manual switch during generation',async t=>{
 const f=fixture(t);
 await withLetterChat(f,c=>c.openCharacterChat('manual'));
 assert.equal(f.getContext().chatId,'manual');assert.equal(f.warnings.length,1);
});
test('only scoped temporary context receives a user message',async()=>{
 const eventSource=new EventEmitter(),chat=Object.freeze([{mes:'past'}]);
 const ctx={eventSource,chat,eventTypes:{GENERATION_STARTED:'start'},name1:'U',async generateQuietPrompt(opts){
  const core=[...chat];
  eventSource.emit('start','quiet',{});globalThis.qianliMirrorLetter(core,100,assert.fail,'quiet');
  assert.equal(core.length,1);
  eventSource.emit('start','quiet',{force_chid:opts.forceChId});globalThis.qianliMirrorLetter(core,100,assert.fail,'quiet');
  assert.equal(core[1].mes,'write');assert.equal(core[1].is_user,true);return 'answer';
 }};
 assert.equal(await nativeLetter(ctx,'write',()=>true),'answer');
 assert.equal(chat.length,1);assert.equal(eventSource.listenerCount('start'),0);
});
