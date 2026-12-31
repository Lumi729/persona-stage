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
test('global collection adds the home mirror and handles old gallery packs',async t=>{
    globalThis.createImageBitmap=async()=>({close(){}});
    t.after(()=>delete globalThis.createImageBitmap);
    const data=Object.fromEntries(['back','decor','plate','frame','jointFrame','mirror'].map(key=>[key,'iVBORw==']));
    data.music='SUQz';
    for(const version of [1,2]){
        const pack=await importPack(new Blob([JSON.stringify({...data,format:'qianli-theme-'+version})]),async b=>b.type,async()=>{});
        assert.equal(pack.music,'audio/mpeg');
        assert.equal(pack.mirror,version===2?'image/png':undefined);
    }
});
