import test from 'node:test';
import assert from 'node:assert/strict';
import {localPoints,frameState,frameOffsets,jointPose,jointEditor,applyFrames,portraitState} from '../joint-pose.mjs';
const ids=['a','char/b'];
test('layout is separate from the image, other halls, a joint photo, and other pairings',()=>{
 const room={},left=frameState(room,ids,'a');
 left.pose={photo:left.key,scale:.8,offsetX:10,offsetY:-15};left.gap=15;
 const copy=JSON.parse(JSON.stringify(room));
 const restored=frameState(copy,[...ids].reverse(),'a');
 assert.deepEqual(jointPose(restored),{scale:.8,offsetX:10,offsetY:-15});
 assert.equal(restored.gap,15);
 for(const other of [frameState({},ids,'a'),frameState(room,['a'],'a'),frameState(room,ids,null),frameState(room,['a','b'],'a'),portraitState(room,ids,'a',{})]){
  assert.deepEqual(jointPose(other),{scale:1,offsetX:0,offsetY:0});
 }
});
test('the spacing slider moves both edges equally without resizing and each zoom keeps the opposite frame fixed',()=>{
 const room={},frames=ids.map(id=>frameState(room,ids,id));
 const [left,right]=frames;
 const initial=frameOffsets(frames);
 left.pose={photo:left.key,scale:.75,offsetX:0,offsetY:0};
 assert.deepEqual(frameOffsets(frames)[1],initial[1]);
 right.pose={photo:right.key,scale:1.1,offsetX:0,offsetY:0};
 for(const gap of [0,2,14,30]){
  right.gap=gap;
  const [a,b]=frameOffsets(frames);
  const actualGap=51+.49*(b.offsetX-a.offsetX)-24.5*(a.scale+b.scale);
  assert.ok(Math.abs(actualGap-gap)<.0001);
  assert.equal(a.scale,.75);assert.equal(b.scale,1.1);
 }
});
test('editor adjusts and restores spacing, with independent inner and outer transforms',()=>{
 const room={};
 const el=()=>({style:{},append(...children){this.children=children},setAttribute(){},classList:{add(){},remove(){},toggle(){}}});
 const hall=el(),wall={setPointerCapture(){}},button=(text,click)=>({...el(),text,click});
 const targets=ids.map(id=>({mount:{...el(),offsetWidth:100,offsetHeight:200},photo:el(),layout:frameState(room,ids,id),asset:id,pair:portraitState(room,ids,id,{})}));
 const edit=jointEditor({hall,wall,el,button,save(){},schedule(){},center:()=>null,targets:()=>targets,renderLayout:()=>applyFrames(targets),renderPose:()=>assert.fail()});
 const [tray,sides,gap,rotation]=hall.children;
 edit.layout();assert.equal(gap.hidden,false);
 gap.children[1].value=16;gap.children[1].oninput();
 assert.equal(targets[0].layout.gap,16);
 sides.children[1].click();tray.children[2].click();
 assert.equal(jointPose(targets[1].layout).scale,1.05);
 assert.equal(jointPose(targets[1].pair).scale,1);
 const angle=rotation.children[2];angle.value=-15;angle.oninput();
 rotation.children[3].click();
 assert.match(targets[1].mount.style.transform,/rotate\(-14deg\)/);
 assert.doesNotMatch(targets[0].mount.style.transform,/rotate/);
 rotation.children[5].click();
 assert.equal(targets[1].layout.angle,0);
 assert.equal(jointPose(targets[1].layout).scale,1.05);
 assert.equal(targets[0].layout.gap,16);
 gap.children[3].click();assert.equal(targets[1].layout.gap,2);
 edit.close();assert.equal(gap.hidden,true);
});
test('rotation follows each person after reordering and stays separate from joint and solo frames',()=>{
 const room={},a=frameState(room,ids,ids[0]),b=frameState(room,ids,ids[1]);
 a.angle=12;b.angle=-8;
 const saved=JSON.parse(JSON.stringify(room)),reverse=ids.slice().reverse();
 assert.equal(frameState(saved,reverse,ids[0]).angle,12);
 assert.equal(frameState(saved,reverse,ids[1]).angle,-8);
 assert.equal(frameState(saved,ids,null).angle,0);
 assert.equal(frameState(saved,[ids[0]],ids[0]).angle,0);
 assert.equal(frameState({},ids,ids[0]).angle,0);
 a.angle=181;assert.equal(a.angle,180);
 b.angle=-220;assert.equal(b.angle,-180);
});
test('rotated inner gesture follows the screen and preserves finger distance',()=>{
 const [p,q]=localPoints([{x:0,y:0},{x:30,y:0}],90);
 assert.ok(Math.abs(q.x)<1e-8);assert.equal(q.y,-30);
 assert.equal(Math.hypot(q.x-p.x,q.y-p.y),30);
});
