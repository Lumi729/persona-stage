import test from 'node:test';
import assert from 'node:assert/strict';
import {mailboxes,correspondents} from '../album.mjs';
import {mailboxKey} from '../mirror.mjs';
const pair=['u.png','char/c.png'];
const key=(user,avatar,chatId)=>mailboxKey(user,{characters:[{avatar}],characterId:0,chatId});
test('album matches both exact mailbox participants across chats without duplicating letters',()=>{
 const letters={},first=key('u.png','c.png','one'),second=key('u.png','c.png','two');
 letters[first]=[{text:'A'}];letters[second]=[{text:'B'}];
 letters[key('other','c.png','one')]=[{text:'private'}];
 letters[key('u.png','other','one')]=[{text:'private'}];
 letters.bad=[{text:'private'}];
 assert.deepEqual(mailboxes(pair,letters).map(x=>x.chat),['one','two']);
 assert.deepEqual(mailboxes(pair.slice().reverse(),letters),mailboxes(pair,letters));
 letters[first].unshift({text:'new'});assert.equal(mailboxes(pair,letters)[0].mail[0].text,'new');
 delete letters[first];assert.equal(mailboxes(pair,letters).length,1);
});
test('same-type pairs never resolve to a real mailbox',()=>{
 assert.equal(correspondents(['char/c.png','char/u.png']),null);
 assert.equal(correspondents(['u.png','c.png']),null);
 assert.deepEqual(correspondents(pair),{user:'u.png',avatar:'c.png'});
});
