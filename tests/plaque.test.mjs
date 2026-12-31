import test from 'node:test';
import assert from 'node:assert/strict';
import {dragPlate,plaqueState,plateEffects,shiftText,downloadFont} from '../plaque.mjs';

test('plaque belongs to one room and pair regardless of side',()=>{
    const {key}=plaqueState({},['a','b']);
    const room={plateLayouts:{[key]:{size:125,angle:-28,x:10,y:-3}}};
    assert.equal(plaqueState(room,['b','a']).angle,-28);
    assert.equal(plaqueState(room,['a']).size,100);
    assert.equal(plaqueState({},['a','b']).x,0);
});
test('drag relative to hall and pinch around midpoint with size limits',()=>{
    const start=plaqueState({},['a']),p=(x,y=0)=>({x,y});
    const moved=dragPlate(start,[p(0)],[p(40,-60)],400,600);
    assert.equal(moved.x,10);assert.equal(moved.y,-10);
    for(const [radius,size] of [[5,50],[75,150],[180,200]]){
        const next=dragPlate(moved,[p(-50),p(50)],[p(-radius),p(radius)],400,600);
        assert.deepEqual(next,{...moved,size});
    }
});

test('plate art and independent typography survive movement and swapping',()=>{
    const initial=plaqueState({},['a','b']);
    const letters={姓名:{font:'宋体',px:24,color:'#aa1133'},编号:{px:9}};
    const room={plateLayouts:{[initial.key]:{art:'image',letters}}};
    const state=dragPlate(plaqueState(room,['b','a']),[{x:1,y:1}],[{x:3,y:2}],100,100);
    assert.equal(state.art,'image');
    assert.deepEqual(state.letters,letters);
    assert.deepEqual(plaqueState(room,['a']).letters,{});
});

test('plate effects are independent, bounded and cleared at zero',()=>{
    const style=plateEffects({stroke:50,strokeColor:'#abcdef',glow:25,glowColor:'#ff0000',shadow:110,shadowColor:'#0000ff'});
    assert.equal(style.webkitTextStroke,'1.50px #abcdef');
    assert.match(style.textShadow,/rgba\(255,0,0,0.25\)/);
    assert.match(style.textShadow,/rgba\(0,0,255,1\)/);
    assert.deepEqual(plateEffects({glow:0,shadow:-1}),{webkitTextStroke:'',paintOrder:'',textShadow:''});
});

test('text drag follows screen axes on a scaled and rotated plaque',()=>{
    assert.deepEqual(shiftText({tx:4,ty:5},20,40,90,200),{tx:24,ty:-5});
    assert.deepEqual(shiftText({},1000,-1000,0,50),{tx:300,ty:-300});
});
test('font downloads require HTTPS and omit credentials',async t=>{
    const fetcher=t.mock.method(globalThis,'fetch',async(url,opts)=>{
        assert.equal(opts.credentials,'omit');
        assert.equal(opts.referrerPolicy,'no-referrer');
        return new Response('woff');
    });
    await assert.rejects(downloadFont('http://example.org/font.ttf'));
    await assert.rejects(downloadFont('https://pass@example.org/font.ttf'));
    assert.equal(fetcher.mock.callCount(),0);
    assert.equal(await (await downloadFont('https://example.org/font.woff')).text(),'woff');
});

test('custom text stays paired with its own style after deleting a middle line',()=>{
    const members=['a','char/b'],key=plaqueState({},members).key;
    const lines=[{id:'line-1',text:'First'},{id:'line-3',text:'Last'}];
    const letters={'line-3':{tx:13,ty:-70,tilt:-7,fontId:'font',glow:65}};
    const room={plateLayouts:{[key]:{lines,sequence:3,letters,hiddenFields:{编号:true}}}};
    const restored=plaqueState(JSON.parse(JSON.stringify(room)),members.reverse());
    assert.deepEqual(restored.lines,lines);
    assert.deepEqual(restored.letters[restored.lines[1].id],letters['line-3']);
    assert.equal(restored.sequence,3);
    assert.equal(restored.hiddenFields.编号,true);
    assert.deepEqual(plaqueState(room,['a']).lines,[]);
    assert.deepEqual(plaqueState({},members).lines,[]);
});
