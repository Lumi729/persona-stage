import test from 'node:test';
import assert from 'node:assert/strict';
import {mailboxKey,paragraphs,letterPrompt} from '../mirror.mjs';
test('split selectable paragraphs without rewriting prose',()=>{
 assert.deepEqual(paragraphs(' 第一行\r\n\n第二行 '),['第一行','第二行']);
 assert.deepEqual(paragraphs(null),[]);
});
test('keep user, character and branch mail separate',()=>{
 const c={characters:[{avatar:'a'}],characterId:0,chatId:'first'};
 const keys=[mailboxKey('one',c),mailboxKey('two',c),mailboxKey('one',{...c,chatId:'other'}),mailboxKey('one',{...c,characters:[{avatar:'b'}]})];
 assert.equal(new Set(keys).size,4);
 assert.equal(mailboxKey('one',{...c,groupId:'abc'}),'');
 assert.equal(mailboxKey('',c),'');
});
test('letter includes only supplied text, excludes system and hidden reasoning',()=>{
 const p=letterPrompt('梨梨',{name:'A',description:'画师',secret:'hidden'},'花园',[{is_system:true,mes:'system'},{mes:'海边',extra:{reasoning:'hidden'}}],'晚安');
 assert.match(p,/海边/);assert.match(p,/画师/);assert.doesNotMatch(p,/system|hidden/);
});

import {quietLetter,mailTitle} from '../mirror.mjs';
import {EventEmitter} from 'node:events';
test('letters use a scoped quiet User prompt, leave chat and other generations untouched',async()=>{
 const bus=new EventEmitter(),history=[{is_user:true,mes:'hi'}];
 const ctx={chat:history,mainApi:'openai',eventTypes:{CHAT_COMPLETION_PROMPT_READY:'ready'},eventSource:bus,
  async generateQuietPrompt({quietPrompt,skipWIAN}){
   assert.equal(skipWIAN,false);
   const chat=[{role:'system',content:'preset '+quietPrompt+' world'}];
   const other=[{role:'system',content:'unchanged'}];
   bus.emit('ready',{chat:other});assert.equal(other[0].content,'unchanged');
   bus.emit('ready',{chat});
   assert.deepEqual(chat,[{role:'system',content:'preset'},{role:'user',content:'request'},{role:'system',content:'world'}]);
   return '《春山》\nDear';
  }};
 assert.equal(mailTitle(await quietLetter(ctx,'request')),'春山');
 assert.equal(bus.listenerCount('ready'),0);
 assert.deepEqual(history,[{is_user:true,mes:'hi'}]);
 ctx.generateQuietPrompt=async()=>{throw Error('offline')};
 await assert.rejects(quietLetter(ctx,'x'),/offline/);assert.equal(bus.listenerCount('ready'),0);
});
