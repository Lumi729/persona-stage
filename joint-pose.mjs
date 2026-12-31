import {gesturePose} from './core.mjs';

export function jointPose(pair){
    const saved=pair.pose?.photo===pair.photo?pair.pose:{};
    const {scale,offsetX,offsetY}=gesturePose(saved,[],[],1,1);
    return {scale,offsetX,offsetY};
}
export function applyJoint(img,pose){
    img.style.transform='translate('+pose.offsetX+'%,'+pose.offsetY+'%) scale('+pose.scale+')';
}

// The wall retains its normal tap / swipe unless a hold or a pinch takes ownership.
export function jointEditor({hall,wall,el,button,save,schedule,center,renderPose}){
    const tray=el('div',null,'pose-tray joint-tray'),slider=el('input'),percent=el('output');
    const points=new Map();
    let selected=null,start=null,baseline=null,timer,dirty=false,pinchOnly=false;
    slider.type='range';slider.min=50;slider.max=200;slider.setAttribute('aria-label','合照缩放');
    tray.hidden=true;
    function sync(p){
        slider.value=Math.round(p.scale*100);percent.textContent=slider.value+'%';
    }
    function open(card){
        if(!card?.photo||center()!==card)return;
        selected=card;tray.hidden=false;sync(jointPose(card.pair));schedule();
    }
    function update(p){
        if(!selected||selected!==center()||selected.pair.photo!==selected.asset)return;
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
        end();selected=null;tray.hidden=true;
    }
    function rebase(){
        const mat=selected.photo.parentElement;
        baseline={pose:jointPose(selected.pair),points:[...points.values()],width:mat.clientWidth,height:mat.clientHeight};
    }
    slider.oninput=()=>zoom(Number(slider.value));
    tray.append(button('−',()=>zoom(+slider.value-5)),slider,button('＋',()=>zoom(+slider.value+5)),percent,
        button('复位',()=>zoom(100,true)),button('完成',()=>{close();schedule()}));
    hall.append(tray);
    const point=e=>({x:e.clientX,y:e.clientY});
    function down(e,card){
        if(!card?.photo||card!==center()||points.size>=2)return false;
        const p=point(e);
        points.set(e.pointerId,p);wall.setPointerCapture(e.pointerId);
        clearTimeout(timer);
        if(selected||points.size===2){
            pinchOnly=!selected;open(card);rebase();return true;
        }
        start=p;
        timer=setTimeout(()=>{
            if(!points.size||center()!==card||!card.photo)return;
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
    return {down,up,cancel,close,editing:()=>!!selected,open:()=>open(center())};
}
