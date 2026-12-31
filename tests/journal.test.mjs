import test from 'node:test';
import assert from 'node:assert/strict';
import {batches,chatIdentity,createJournal,daysTogether,localDay,parseMoments,promptFor} from '../journal.mjs';
function mock(){
    const events={},queue=[],calls=[],settings={},notes=[];
    const c={name1:'梨',characters:[{avatar:'c.png'}],characterId:0,chatId:'chat',chat:[],
        eventTypes:new Proxy({},{get:(o,k)=>k}),eventSource:{on:(k,fn)=>events[k]=fn},
        generateRaw:async({prompt})=>{
            calls.push(prompt);
            const rows=JSON.parse(prompt.split('\n').at(-1));
            return JSON.stringify([{at:rows.at(-1).at,title:'花园',text:'一起看花'}]);
        }};
    let user='a';
    const j=createJournal({getContext:()=>c,active:()=>user,settings,save(){},notify:m=>notes.push(m),changed(){},schedule:f=>queue.push(f)});
    const target=j.identity();
    function turn(){
        events.GENERATION_STARTED('normal');
        c.chat.push({is_user:true,name:'梨',mes:'你好'},{mes:'一起看花',send_date:'2026-01-02 @10h 30m'});
        events.MESSAGE_RECEIVED(c.chat.length-1);events.GENERATION_ENDED();
    }
    async function flush(){while(queue.length)await queue.shift()()}
    return {c,events,turn,flush,j,target,settings,notes,calls,switchUser:()=>user='b'};
}
test('local days include day one and handle leap year',()=>{
 assert.equal(daysTogether('2024-02-28','2024-03-01'),3);
 assert.equal(daysTogether('2026-12-31','2026-12-31'),1);
 assert.equal(localDay('2026-01-02 @10h 30m'),'2026-01-02');
});
test('no groups, no anonymous branch, no cross-user, system, reasoning or metadata',()=>{
 const {c}=mock();
 assert.equal(chatIdentity({...c,groupId:0},'a'),null);
 assert.equal(chatIdentity({...c,chatId:''},'a'),null);
 c.chat=[{is_system:true,mes:'hidden'},{is_user:true,name:'其他',mes:'hidden'},{mes:'visible',extra:{reasoning:'hidden'}}];
 const prompt=promptFor(batches(c,0,3)[0]);
 assert.match(prompt,/visible/);assert.doesNotMatch(prompt,/hidden/);
});
test('manual multi-batch, idempotent rescan, date from source',async()=>{
 const {c,j,target,settings,calls}=mock();
 c.chat=[{mes:'x'.repeat(6100)},{mes:'y',send_date:'2026-01-02 @10h 30m'}];
 const job=j.plan(target.album,0,2);assert.equal(job.parts.length,2);
 assert.equal(await j.run(job),2);
 assert.equal(settings.pairAlbums[target.album][0].date,'2026-01-02');
 assert.equal(j.plan(target.album,0,2).parts.length,0);
 assert.equal(await j.run(job),0);assert.equal(calls.length,2);
 assert.throws(()=>parseMoments('[{"at":123,"title":"x","text":"y"}]',job.parts[0],target.key));
});
test('new completed turns only, quiet generation and duplicate end ignored, disabling persists',async()=>{
 const {events,turn,flush,j,target,calls,c}=mock();
 turn();await flush();assert.equal(calls.length,0);
 c.chat.push({mes:'past'});j.enable(target);
 events.GENERATION_STARTED('quiet');events.MESSAGE_RECEIVED(2);events.GENERATION_ENDED();
 await flush();assert.equal(calls.length,0);
 turn();events.GENERATION_ENDED();await flush();assert.equal(calls.length,1);
 assert.doesNotMatch(calls[0],/past/);
 turn();await flush();assert.equal(calls.length,2);
 assert.equal(JSON.parse(calls[1].split('\n').at(-1)).length,2);
 j.disable(target.key);turn();await flush();assert.equal(calls.length,2);
});
test('changed branch and changed identity discard queued or in-flight data',async()=>{
 const {turn,flush,j,target,c,switchUser,settings,calls}=mock();
 j.enable(target);turn();c.chatId='other';await flush();assert.equal(calls.length,0);
 c.chatId='chat';const job=j.plan(target.album,0,2);
 c.generateRaw=async()=>{switchUser();return '[]'};
 await assert.rejects(j.run(job));assert.equal(settings.pairAlbums,undefined);
});
test('automatic errors suspend, no repeated charges',async()=>{
 const {turn,flush,j,target,c,notes}=mock();
 j.enable(target);let attempts=0;c.generateRaw=async()=>{attempts++;return 'oops'};
 turn();await flush();turn();await flush();
 assert.equal(attempts,1);assert.equal(j.state(target.key).auto,undefined);assert.equal(notes.length,1);
});
test('edited anchor pauses and stop prevents later batches',async()=>{
 const {turn,flush,j,target,c,calls}=mock();
 c.chat.push({mes:'old'});j.enable(target);c.chat[0].mes='edit';turn();await flush();
 assert.equal(calls.length,0);assert.equal(j.state(target.key).auto,undefined);
 c.chat.push({mes:'x'.repeat(10000)});const job=j.plan(target.album,0,4);
 c.generateRaw=async()=>{j.stop();return '[]'};
 await assert.rejects(j.run(job));assert.equal(j.state(target.key).done[0],undefined);
});
test('failed second batch resumes without sending the first part again',async()=>{
 const {c,j,target}=mock();c.chat=[{mes:'x'.repeat(7800)}];
 let n=0;c.generateRaw=async()=>++n===1?'[]':'invalid';
 await assert.rejects(j.run(j.plan(target.album,0,1)));
 const retry=j.plan(target.album,0,1);
 assert.equal(retry.parts.length,1);
 assert.equal(retry.parts[0][0].text.length,3000);
});
