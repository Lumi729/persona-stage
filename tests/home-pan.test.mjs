import test from 'node:test';
import assert from 'node:assert/strict';
import {setupMobile} from '../mobile.mjs';

test('home adjustment allows repeated two-axis drags, step, reset and relock',async t=>{
 const create=()=>({children:[],append(...v){this.children.push(...v)},before(){},addEventListener(){},
  setAttribute(){},classList:{remove(){},add(){},toggle(){}},style:{setProperty(k,v){this[k]=v}}});
 const stage=create(),image=create(),figure={...create(),clientWidth:200,clientHeight:400,setPointerCapture(){},querySelector:()=>image};
 let toggle,pose={scale:1,offsetX:0,offsetY:0};
 const nodes={'.stage':stage,'.actor.main':figure,'.stage-top':{insertBefore(b){toggle=b}}};
 const root={querySelector:s=>nodes[s],querySelectorAll:()=>[figure]};
 globalThis.addEventListener=()=>{};t.after(()=>delete globalThis.addEventListener);
 setupMobile({root,launch:create(),settings:{},el:create,button:(text,click)=>({text,click,setAttribute(){}}),getPose:()=>pose,putPose:(_,v)=>pose=v});
 const evt=(x,y)=>({pointerId:1,button:0,clientX:x,clientY:y,preventDefault(){}});
 function drag(x,y){figure.onpointerdown(evt(100,200));figure.onpointermove(evt(100+x,200+y));figure.onpointerup(evt(100+x,200+y))}
 drag(20,40);assert.equal(pose.offsetX,0);
 toggle.click();drag(20,40);assert.equal(pose.offsetX,10);assert.equal(pose.offsetY,10);
 drag(-40,-80);assert.equal(pose.offsetX,-10);assert.equal(pose.offsetY,-10);
 const tray=stage.children[0],pan=tray.children.at(-1);
 pan.children[2].click();assert.equal(pose.offsetY,-8);
 tray.children[4].click();assert.equal(pose.offsetY,0);assert.equal(pose.offsetX,0);
 tray.children[5].click();drag(40,40);assert.equal(pose.offsetX,0);
 figure.onpointerdown(evt(100,200));await new Promise(r=>setTimeout(r,480));figure.onpointerup(evt(100,200));
 drag(10,40);assert.equal(pose.offsetX,5);assert.equal(pose.offsetY,10);
});
