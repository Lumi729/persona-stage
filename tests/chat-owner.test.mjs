import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyChat,filterChats} from '../chat-owner.mjs';
const user='梨 +.png',personas={[user]:'梨','b.png':'桃'};
const turn=(id,name='梨')=>({is_user:true,name,force_avatar:id?'/thumbnail?type=persona&file='+encodeURIComponent(id)+'&t=1':undefined});
const lock={chat_metadata:{persona:user}};
test('locks and avatar IDs distinguish users even after renames',()=>{
 assert.equal(classifyChat([lock],user,personas),'match');
 assert.equal(classifyChat([turn(user,'旧名')],user,personas),'match');
 assert.equal(classifyChat([turn('b.png')],user,personas),'other');
 assert.equal(classifyChat([lock,turn('b.png')],user,personas),'mixed');
 assert.equal(classifyChat([turn(user),turn('b.png')],user,personas),'mixed');
});
test('only unique names match legacy user turns',()=>{
 assert.equal(classifyChat([turn()],user,personas),'match');
 assert.equal(classifyChat([turn()],user,{...personas,x:'梨'}),'unknown');
 assert.equal(classifyChat([{user_name:'unused'},{name:'梨',is_user:false},{...turn(),is_system:true}],user,personas),'unknown');
 assert.equal(classifyChat([turn(),turn(null,'桃')],user,personas),'mixed');
});
test('same character returns only matching archives, even with failures',async()=>{
 const c={characters:[{avatar:'char.png',name:'C'}],powerUserSettings:{personas},getRequestHeaders:()=>({})};
 const archive={a:[turn(user)],b:[turn('b.png')],c:[turn(user),turn('b.png')],d:[{}],e:[lock]};
 const controller=new AbortController();
 const request=async(url,o)=>{
  const body=JSON.parse(o.body);
  assert.equal(body.avatar_url,'char.png');assert.equal(url,'/api/chats/get');
  return archive[body.file_name]?Response.json(archive[body.file_name]):new Response('',{status:500});
 };
 const scan=()=>filterChats(c,{user,avatar:'char.png'},['a','b','c','d','e','f'],controller.signal,()=>{},request);
 assert.deepEqual(await scan(),{matches:['a','e'],totals:{match:2,other:1,mixed:1,unknown:1,failed:1}});
 controller.abort();await assert.rejects(scan(),{name:'AbortError'});
});
