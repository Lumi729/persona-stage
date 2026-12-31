import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {loadMeow} from '../fitting.mjs';
import {belongsTo,createIllustrator,illustrationRequest,readCast} from '../illustration.mjs';
import {moodOf} from '../journal.mjs';
import {pairKey} from '../rooms.mjs';
const pair={user:'u.png',avatar:'b.png'},key=pairKey(['char/b.png','u.png']);
const moment={type:'moment',id:'one',source:JSON.stringify(['u.png','b.png','chat']),title:'初见',text:'在桥上相遇'};
const c={name1:'其他',characterId:0,characters:[{name:'同名',avatar:'a.png',description:'wrong char'},{name:'同名',avatar:'b.png',data:{description:'银发'}}],
 powerUserSettings:{personas:{'u.png':'梨'},persona_description:'wrong persona',persona_descriptions:{'u.png':{description:'紫眼睛'}}}};
const secondary={url:'https://example.org/v1',model:'mock',preset:'test preset',secret_id:'mock',original_context:'wrong chat'};
const skip=!existsSync(new URL('../../meow/context.js',import.meta.url));
test('retrieve exact identities and bind to original couple even when inactive',()=>{
 assert.deepEqual(readCast(c,pair,'else',()=>({})),{user:'梨',character:'同名',userText:'紫眼睛',charText:'银发'});
 assert.ok(belongsTo(moment,pair,key));
 assert.ok(!belongsTo(moment,{...pair,avatar:'a.png'},key));
 assert.ok(!belongsTo({...moment,source:'[]'},pair,key));
 assert.ok(!belongsTo(moment,pair,'other'));
 assert.equal(moodOf(moment),'心动');
 assert.equal(moodOf({...moment,mood:'羞涩'}),'羞涩');
});
test('regular Bad Cat request stays byte-identical in both modes',{skip},async()=>{
 const api=await loadMeow();
 for(const character_mode of [true,false]){
  const config=Object.freeze({...secondary,character_mode});
  const normal=()=>JSON.stringify(api.buildTagRequest(config,[{id:'original',name:'Z',part:'正文',text:'original'}],1));
  const before=normal();
  const job=illustrationRequest(api,config,readCast(c,pair,'else',()=>({})),moment);
  assert.deepEqual(job.messages.map(x=>x.role),['system','user']);
  assert.ok(job.messages[0].content.startsWith(config.preset));
  const content=JSON.parse(job.messages[1].content);
  assert.deepEqual(Object.keys(content),['appearance_reference','passages']);
  assert.match(content.appearance_reference,/紫眼睛.*银发/s);
  assert.match(content.passages[0].text,/初见.*心动.*桥/s);
  assert.doesNotMatch(JSON.stringify(job),/wrong/);
  assert.equal(normal(),before);
 }
});
test('mock route saves to originating memory only, stale output discarded',{skip},async t=>{
 const api=await loadMeow();
 const target=structuredClone(moment),other={...moment,id:'two'};
 const settings={pairAlbums:{[key]:[target,other]}};
 const ext={meow_secondary:secondary,meow:{...api.DEFAULTS,seed:42},meow_advanced:{transport:'direct',parameters:'{}'}};
 const before=JSON.stringify(ext);let change=()=>{},calls=0;
 const route={url:'',verify(){},image:async data=>{
    assert.match(data.input,/two people/);change();calls++;
    return 'data:image/png;base64,iVBORw0KGgoAAA==';
 }};
 const original=globalThis.fetch;
 const mocks={
    document:{getElementById:()=>({meowImageRoute:{snapshot:()=>route}})},confirm:()=>true,
    createImageBitmap:async()=>({close(){}}),
    fetch:async(url,init)=>{
        if(url.startsWith('data:'))return original(url,init);
        assert.equal(url,'/api/backends/chat-completions/generate');
        const request=JSON.parse(init.body);assert.match(request.messages[1].content,/在桥上相遇/);
        return Response.json({choices:[{message:{content:JSON.stringify({scenes:[{source_ids:['memory'],prompt:'two people'}]})}}]});
    }
 };
 for(const [k,v] of Object.entries(mocks)){const old=globalThis[k];globalThis[k]=v;t.after(()=>{globalThis[k]=old})}
 const illustrator=createIllustrator({getContext:()=>({...c,extensionSettings:ext,getRequestHeaders:()=>({})}),settings,save(){},notify(){},active:()=>'else',profile:()=>({}),storeAsset:async()=> 'asset',deleteAsset:async()=>{}});
 async function draw(){
    const p=illustrator.preview(pair,key,target);
    return p.draw(p.cast.userText,p.cast.charText,()=>{});
 }
 await draw();assert.deepEqual(target.illustrations,['asset']);assert.equal(other.illustrations,undefined);
 const first=target.artHistory[0];
 assert.equal(first.payload.seed,42);
 assert.equal(first.memory,'在桥上相遇');
 const task=illustrator.preview(pair,key,target);
 await task.draw('','',()=>{},{reuse:{...first.scene,prompt:'two people, edited'},source:first});
 assert.equal(target.artHistory.length,2);
 assert.match(target.artHistory[1].payload.prompt,/edited/);
 assert.doesNotMatch(first.payload.prompt,/edited/);
 assert.notEqual(target.artHistory[1].payload.seed,42);
 change=()=>{target.text='edited'};await assert.rejects(draw(),/修改/);
 target.text=moment.text;change=()=>settings.pairAlbums[key].shift();await assert.rejects(draw(),/删除/);
 assert.equal(calls,4);assert.equal(other.illustrations,undefined);
 assert.equal(JSON.stringify(ext),before);assert.equal(illustrator.busy(),false);
});
