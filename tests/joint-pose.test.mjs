import test from 'node:test';
import assert from 'node:assert/strict';
import {jointEditor,jointPose,applyJoint} from '../joint-pose.mjs';
function fixture(){
    const el=()=>({append(...children){this.children=children},setAttribute(){}});
    const button=(text,click)=>({text,click});
    const wall={setPointerCapture(){}},hall=el(),card={pair:{photo:'a'},photo:{parentElement:{clientWidth:200,clientHeight:100},style:{}},asset:'a'};
    let saved=0;
    const editor=jointEditor({wall,hall,el,button,center:()=>card,save:()=>saved++,schedule(){},renderPose:(c,p)=>applyJoint(c.photo,p)});
    const event=(x,y,id=1)=>({clientX:x,clientY:y,pointerId:id,preventDefault(){}});
    return {editor,card,wall,event,tray:hall.children[0],saved:()=>saved};
}
test('quick swipe is left to carousel, cancelled hold never opens controls',async()=>{
 const {editor,card,wall,event,saved}=fixture();
 assert.equal(editor.down(event(10,10),card),false);
 wall.onpointermove(event(50,10));assert.equal(editor.up(event(50,10)),false);
 editor.down(event(10,10),card);editor.cancel(event(10,10));
 await new Promise(r=>setTimeout(r,470));
 assert.equal(editor.editing(),false);assert.equal(saved(),0);
});
test('hold moves photo in frame coordinates, reset and new asset are centered',async()=>{
 const {editor,card,wall,event,tray,saved}=fixture();
 editor.down(event(20,30),card);await new Promise(r=>setTimeout(r,470));
 assert.equal(editor.editing(),true);
 wall.onpointermove(event(40,50));assert.equal(editor.up(event(40,50)),true);
 assert.equal(saved(),1);
 assert.deepEqual(jointPose(card.pair),{scale:1,offsetX:10,offsetY:20});
 tray.children[2].click();assert.equal(card.pair.pose.scale,1.05);
 assert.deepEqual(jointPose({...card.pair,photo:'new'}),{scale:1,offsetX:0,offsetY:0});
 tray.children[4].click();assert.equal(card.photo.style.transform,'translate(0%,0%) scale(1)');
 tray.children[5].click();assert.equal(editor.editing(),false);
});
test('two fingers take over from swipe and clamp scale before saving',()=>{
 const {editor,card,wall,event,tray}=fixture();
 editor.down(event(10,20),card);assert.equal(editor.down(event(40,20,2),card),true);
 wall.onpointermove(event(100,20,2));assert.equal(tray.children[1].value,200);
 assert.equal(editor.up(event(100,20,2)),true);assert.equal(editor.up(event(10,20)),true);
 assert.deepEqual(jointPose(card.pair),{scale:2,offsetX:0,offsetY:0});editor.close();
});
