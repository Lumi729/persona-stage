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
