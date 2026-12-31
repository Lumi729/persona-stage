import test from 'node:test';
import assert from 'node:assert/strict';
import {artRecord,saveScene,artParams,toolsForArt} from '../art-view.mjs';
test('per image edits preserve the first scene and unrelated versions',()=>{
 const item={illustrations:['a','b','c'],artHistory:[{asset:'b',scene:{prompt:'old'}},{asset:'a',scene:{prompt:'other'}}]};
 const edit={prompt:'night',characters:[{name:'A',x:.1,y:.9,prompt:'green'}]};
 saveScene(item,'b',edit);edit.characters[0].prompt='changed';
 assert.equal(artRecord(item,'b').scene.characters[0].prompt,'green');
 saveScene(item,'b',{prompt:'sunrise'});
 assert.equal(artRecord(item,'b').original.prompt,'old');
 assert.equal(artRecord(item,'a').scene.prompt,'other');
 assert.equal(saveScene(item,'c',edit).original,null);
 assert.throws(()=>saveScene(item,'gone',edit));
});
test('history excludes API credentials and encoded references',()=>{
 assert.deepEqual(artParams({prompt:'pink',token:'secret',seed:0,direct:{model:'v4',parameters:{image:'large'}}}),{prompt:'pink',seed:0,model:'v4'});
 assert.deepEqual(toolsForArt.map(t=>t[0]),['img2img','inpaint','vibe','vibelib','reference','reverse','meta','director']);
});
