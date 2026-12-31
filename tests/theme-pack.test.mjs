import test from 'node:test';
import assert from 'node:assert/strict';
import {importPack} from '../theme-pack.mjs';
test('invalid theme format writes nothing',async()=>{
    await assert.rejects(importPack(new Blob(['{}']),assert.fail,assert.fail),/千梨镜/);
});
test('failed theme import removes only newly staged files',async t=>{
    globalThis.createImageBitmap=async()=>({close(){}});
    t.after(()=>delete globalThis.createImageBitmap);
    const removed=[],raw='iVBORw==';
    await assert.rejects(importPack(new Blob([JSON.stringify({format:'qianli-theme-1',back:raw,decor:raw})]),async()=>crypto.randomUUID(),async id=>removed.push(id)),/缺失/);
    assert.equal(removed.length,2);
});
