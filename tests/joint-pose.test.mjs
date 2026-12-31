import test from 'node:test';
import assert from 'node:assert/strict';
import {jointEditor,jointPose,applyJoint,portraitState} from '../joint-pose.mjs';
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
test('framing follows the individual after reorder, without overwriting home, other art or rooms',()=>{
 const room={},single={},members=['user','char/b'],cfg=Object.freeze({image:'dress',scale:1.15,offsetX:8,offsetY:3,mirror:true});
 const state=portraitState(room,members,'user',cfg);
 assert.equal(jointPose(state).scale,1.15);
 state.pose={photo:state.photo,scale:1.4,offsetX:-12,offsetY:5};
 const read=(hall,ids,id,profile)=>jointPose(portraitState(hall,ids,id,profile));
 assert.deepEqual(read(JSON.parse(JSON.stringify(room)),[...members].reverse(),'user',cfg),{scale:1.4,offsetX:-12,offsetY:5});
 assert.equal(read(room,members,'char/b',{}).scale,1);
 assert.equal(read(room,['user'],'user',cfg).scale,1.15);
 assert.equal(read(room,members,'user',{image:'new'}).scale,1);
 assert.equal(read(single,members,'user',cfg).scale,1.15);
 const img={style:{}};applyJoint(img,jointPose(state),true);
 assert.match(img.style.transform,/scaleX\(-1\)/);
});
test('two frames have separate zoom and reset, a pinch across frames stays on the first',()=>{
 const room={},ids=['a','char/b'];
 const cards=ids.map(id=>({photo:{alt:id,parentElement:{clientWidth:100,clientHeight:200}},asset:id,pair:portraitState(room,ids,id,{})}));
 const el=()=>({append(...children){this.children=children},setAttribute(){}});
 const button=(text,click)=>({...el(),text,click});
 const wall={setPointerCapture(){}},hall=el();
 const editor=jointEditor({wall,hall,el,button,center:()=>null,targets:()=>cards,save(){},schedule(){},renderPose(){}});
 const [tray,sides]=hall.children;
 const event=(i,x)=>({clientX:x,clientY:10,pointerId:i,preventDefault(){}});
 editor.down(event(1,40),cards[1]);editor.down(event(2,20),cards[0]);
 wall.onpointermove(event(2,10));editor.up(event(2,10));editor.up(event(1,40));
 assert.equal(jointPose(cards[1].pair).scale,1.5);assert.equal(jointPose(cards[0].pair).scale,1);
 sides.children[0].click();tray.children[0].click();
 assert.equal(jointPose(cards[0].pair).scale,.95);
 sides.children[1].click();tray.children[4].click();
 assert.equal(jointPose(cards[1].pair).scale,1);assert.equal(jointPose(cards[0].pair).scale,.95);
 editor.close();assert.equal(sides.hidden,true);
});
test('joint portrait uses centered coordinates, pans both ways and keeps frame independent',()=>{
 const {editor,card,wall,event,tray}=fixture();
 card.pair.joint=true;
 card.pair.pose={photo:'a',scale:.83,offsetY:40};
 assert.deepEqual(jointPose(card.pair),{scale:1,offsetX:0,offsetY:0});
 editor.open();const zoom=tray.children[1];zoom.value=300;zoom.oninput();
 editor.down(event(20,20),card);wall.onpointermove(event(20,110));editor.up(event(20,110));
 assert.equal(jointPose(card.pair).offsetY,90);
 editor.down(event(20,110),card);wall.onpointermove(event(20,-70));editor.up(event(20,-70));
 assert.equal(jointPose(card.pair).offsetY,-90);
 tray.children[4].click();assert.deepEqual(jointPose(card.pair),{scale:1,offsetX:0,offsetY:0});
});
