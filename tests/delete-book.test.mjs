import test from 'node:test';
import assert from 'node:assert/strict';
import {removeBook} from '../album.mjs';
import {pairKey} from '../rooms.mjs';
const pair=['u','char/c'],root=pairKey(pair),a='["u","c","a"]',b='["u","c","b"]';
test('remove a single book and keep shared media and letters',()=>{
 const s={albumShelf:{[root]:[{id:'one',chat:'a'},{id:'two',chat:'b'}]},pairAlbums:{one:[{asset:'p',illustrations:['x','y'],artHistory:[{asset:'x'}]}],two:[{asset:'y'}]},journalChats:{[a]:{auto:{}},[b]:{}},loveStarts:{one:'date'},mailBook:'one',letters:{[a]:['letter']}};
 assert.deepEqual(removeBook(s,pair,'one'),['p','x']);
 assert.equal(s.pairAlbums.one,undefined);assert.equal(s.albumShelf[root][0].id,'two');
 assert.deepEqual(s.journalChats,{[b]:{}});assert.deepEqual(s.loveStarts,{});assert.equal(s.mailBook,'');
 assert.deepEqual(s.letters[a],['letter']);assert.throws(()=>removeBook(s,pair,'one'));
});
test('original can be removed independently',()=>{
 const s={albumShelf:{[root]:[{id:'one',chat:'a'}]},journalChats:{[a]:{},[b]:{}},mailBook:'one'};
 removeBook(s,pair,root);assert.ok(s.removedOriginals[root]);assert.deepEqual(s.journalChats,{[a]:{}});assert.equal(s.mailBook,'one');
});
