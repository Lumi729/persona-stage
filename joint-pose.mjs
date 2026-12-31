import {gesturePose} from './core.mjs';

// Keep framing separate from the home portrait, the joint photo and other halls.
export function portraitState(room,members,id,cfg){
    const key=JSON.stringify([[...members].sort(),id,cfg.image||'avatar']);
    const photo=cfg.image||id;
    return {
        photo,key,
        get pose(){return room.framing?.[key]||{...(cfg.image?cfg:{}),photo}},
        set pose(value){room.framing??={};room.framing[key]=value}
    };
}
export function jointPose(pair){
    const saved=pair.pose?.photo===pair.photo?pair.pose:{};
    const {scale,offsetX,offsetY}=gesturePose(saved,[],[],1,1);
    return {scale,offsetX,offsetY};
}
export function applyJoint(img,pose,mirror=false){
    img.style.transform='translate('+pose.offsetX+'%,'+pose.offsetY+'%) scale('+pose.scale+')'+(mirror?' scaleX(-1)':'');
}

// The wall retains its normal tap / swipe unless a hold or a pinch takes ownership.
export function jointEditor({hall,wall,el,button,save,schedule,center,targets=()=>[center()],renderPose}){
    const tray=el('div',null,'pose-tray joint-tray'),slider=el('input'),percent=el('output');
    const points=new Map();
    const sides=el('div',null,'joint-sides');
    const sideButtons=['左框','右框'].map((title,i)=>button(title,()=>{
        const target=targets()[i];if(!points.size&&target)open(target);
    }));
    sides.append(...sideButtons);sides.hidden=true;
    function highlight(card){
        selected?.mount?.classList.remove('pose-selected');
        selected=card;
        if(!card){sides.hidden=true;return}
        card.mount?.classList.add('pose-selected');
        const frames=targets();sides.hidden=frames.length!==2;
        if(!sides.hidden)sideButtons.forEach((b,i)=>{
            b.textContent=(i?'右框 · ':'左框 · ')+frames[i].photo.alt;
            b.setAttribute('aria-pressed',String(frames[i]===card));
        });
        slider.setAttribute('aria-label',(card.photo.alt||'画面')+'缩放');
    }
    let selected=null,start=null,baseline=null,timer,dirty=false,pinchOnly=false;
    slider.type='range';slider.min=50;slider.max=200;slider.setAttribute('aria-label','合照缩放');
    tray.hidden=true;
    function sync(p){
        slider.value=Math.round(p.scale*100);percent.textContent=slider.value+'%';
    }
    function open(card){
        if(!card?.photo||!targets().includes(card))return;
        highlight(card);tray.hidden=false;sync(jointPose(card.pair));schedule();
    }
    function update(p){
        if(!selected||!targets().includes(selected)||selected.pair.photo!==selected.asset)return;
        const pose={photo:selected.asset,scale:p.scale,offsetX:p.offsetX,offsetY:p.offsetY};
        selected.pair.pose=pose;dirty=true;renderPose(selected,pose);sync(pose);
    }
    function commit(){if(dirty){dirty=false;save()}}
    function zoom(value,reset=false){
        if(!selected||points.size)return;
        const p=jointPose(selected.pair);p.scale=Math.min(200,Math.max(50,value))/100;
        if(reset)p.offsetX=p.offsetY=0;
        update(p);commit();
    }
    function end(){
        clearTimeout(timer);points.clear();start=null;baseline=null;pinchOnly=false;commit();
    }
    function close(){
        end();highlight(null);tray.hidden=true;
    }
    function rebase(){
        const mat=selected.photo.parentElement;
        baseline={pose:jointPose(selected.pair),points:[...points.values()],width:mat.clientWidth,height:mat.clientHeight};
    }
    slider.oninput=()=>zoom(Number(slider.value));
    tray.append(button('−',()=>zoom(+slider.value-5)),slider,button('＋',()=>zoom(+slider.value+5)),percent,
        button('复位',()=>zoom(100,true)),button('完成',()=>{close();schedule()}));
    hall.append(tray,sides);
    const point=e=>({x:e.clientX,y:e.clientY});
    function down(e,card){
        if(!card?.photo||!targets().includes(card)||points.size>=2)return false;
        // A pinch belongs to the frame touched first, even if the second finger lands across the seam.
        if(points.size)card=start.card;

        const p=point(e);
        points.set(e.pointerId,p);wall.setPointerCapture(e.pointerId);
        clearTimeout(timer);
        if(points.size===1)start={...p,card};
        if(selected||points.size===2){
            pinchOnly=!selected;open(card);rebase();return true;
        }

        timer=setTimeout(()=>{
            if(!points.size||!targets().includes(card)||!card.photo)return;
            open(card);rebase();
        },450);
        return false;
    }
    function move(e){
        if(!points.has(e.pointerId))return;
        const p=point(e);
        if(!baseline){
            if(Math.hypot(p.x-start.x,p.y-start.y)>9)end();
            return;
        }
        points.set(e.pointerId,p);
        const pose=gesturePose(baseline.pose,baseline.points,[...points.values()],baseline.width,baseline.height);
        if(pinchOnly){pose.offsetX=baseline.pose.offsetX;pose.offsetY=baseline.pose.offsetY}
        update(pose);e.preventDefault();
    }
    function up(e){
        if(!points.delete(e.pointerId))return false;
        const consumed=!!baseline;
        if(!points.size)end();else if(selected)rebase();
        return consumed;
    }
    function cancel(e){if(points.has(e.pointerId))end()}
    wall.onpointermove=move;
    wall.oncontextmenu=e=>{if(center()?.frame.contains(e.target))e.preventDefault()};
    return {down,up,cancel,close,editing:()=>!!selected,open:()=>open(targets()[0])};
}
