import test from 'node:test';
import assert from 'node:assert/strict';
import {dragPlate,plaqueState,plateEffects} from '../plaque.mjs';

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
