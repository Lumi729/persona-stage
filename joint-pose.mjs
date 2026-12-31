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
// A vertical photo in a horizontal frame must be scaled before it is clipped.
export function photoPose(p){
    const limit=(v,min,max)=>Math.max(min,Math.min(max,v));
    const scale=limit(Number(p.scale)||1,.5,8);
    const edge=Math.max(30,Math.abs(scale-1)*50);
    return {scale,offsetX:limit(Number(p.offsetX)||0,-edge,edge),offsetY:limit(Number(p.offsetY)||0,-edge,edge)};
}
export function jointPose(pair){
    const saved=pair.pose?.photo===pair.photo?pair.pose:{};
    if(pair.joint&&pair.photo)return photoPose(saved.centered?saved:{scale:1});
    const {scale,offsetX,offsetY}=gesturePose(saved,[],[],1,1);
    return {scale,offsetX,offsetY};
}
export function applyJoint(img,pose,mirror=false){
    img.style.transform='translate('+pose.offsetX+'%,'+pose.offsetY+'%) scale('+pose.scale+')'+(mirror?' scaleX(-1)':'');
}

// Frame geometry belongs to a hall and a cast. Changing the image inside
// the same frame must not move it; single, paired and joint layouts differ.
export function frameState(room,members,member){
    const group=JSON.stringify([member==null?'joint':'portraits',[...members].sort()]);
    const key=JSON.stringify([group,member??null]);
    return {
        key,group,photo:key,
        get pose(){return room.framePoses?.[key]||{photo:key}},
        set pose(value){room.framePoses??={};room.framePoses[key]=value},
        get angle(){return room.frameAngles?.[key]??0},
        set angle(value){
            room.frameAngles??={};
            room.frameAngles[key]=Number.isFinite(value)?Math.max(-180,Math.min(180,Math.round(value))):0;
        },
        get gap(){return room.frameGaps?.[group]??2},
        set gap(value){room.frameGaps??={};room.frameGaps[group]=Math.max(0,Math.min(30,value))}
    };
}
export function frameOffsets(states){
    const poses=states.map(jointPose);
    // The split view has two equal 49% mounts and a native 2% gutter.
    // Compensate for zoom so spacing can be changed without resizing either frame.
    if(poses.length!==2)return poses;
    const halfGap=(states[0].gap-2)/.98;
    return poses.map((p,i)=>{
        const shift=halfGap+(p.scale-1)*50;
        return {...p,offsetX:p.offsetX+(i?shift:-shift)};
    });
}
export function applyFrames(frames){
    const poses=frameOffsets(frames.map(f=>f.layout));
    frames.forEach((f,i)=>{
        applyJoint(f.mount,poses[i]);
        if(f.layout.angle)f.mount.style.transform+=' rotate('+f.layout.angle+'deg)';
    });
}

// The wall retains its normal tap / swipe unless a hold or a pinch takes ownership.
export function jointEditor({hall,wall,el,button,save,schedule,center,targets=()=>[center()],renderLayout=()=>{},renderPose}){
    const tray=el('div',null,'pose-tray joint-tray'),slider=el('input'),percent=el('output');
    let layout=false;
    const state=card=>layout?card.layout:card.pair;
    const points=new Map();
    const gapBar=el('div',null,'frame-gap'),gap=el('input'),amount=el('output');
    gap.type='range';gap.min=0;gap.max=30;gap.step=1;gap.setAttribute('aria-label','双框间距');
    gapBar.append(el('span','间距'),gap,amount,button('恢复间距',()=>setGap(2)));
    gapBar.hidden=true;
    function setGap(n){
        if(!layout||!selected||points.size||targets().length!==2)return;
        selected.layout.gap=n;syncGap();renderLayout();save();
    }
    function syncGap(){
        gapBar.hidden=!layout||!selected||targets().length!==2;
        if(!gapBar.hidden){gap.value=selected.layout.gap;amount.textContent=gap.value+'%'}
    }
    const angleBar=el('div',null,'frame-angle'),angle=el('input'),degrees=el('output');
    angle.type='range';angle.min=-180;angle.max=180;angle.step=1;
    const minus=button('−',()=>rotate(selected.layout.angle-1));
    const plus=button('＋',()=>rotate(selected.layout.angle+1));
    minus.setAttribute?.('aria-label','逆时针一度');plus.setAttribute?.('aria-label','顺时针一度');
    angleBar.append(el('span','角度'),minus,angle,plus,degrees,button('回正',()=>rotate(0)));
    angleBar.hidden=true;
    function syncAngle(){
        angleBar.hidden=!layout||!selected;
        if(angleBar.hidden)return;
        angle.value=selected.layout.angle;
        degrees.textContent=angle.value+'°';
        angle.setAttribute('aria-label',(selected.photo.alt||'当前')+'画框角度');
    }
    function rotate(value){
        if(!layout||!selected||points.size||!targets().includes(selected))return;
        selected.layout.angle=value;syncAngle();renderLayout();save();
    }
    angle.oninput=()=>rotate(Number(angle.value));
    const sides=el('div',null,'joint-sides');
    const sideButtons=['左框','右框'].map((title,i)=>button(title,()=>{
        const target=targets()[i];if(!points.size&&target)open(target);
    }));
    sides.append(...sideButtons);sides.hidden=true;
    function highlight(card){
        selected?.mount?.classList.remove('pose-selected');
        selected=card;syncGap();syncAngle();
        hall.classList?.toggle('split-layout',!!card&&layout&&targets().length===2);
        if(!card){sides.hidden=true;return}
        card.mount?.classList.add('pose-selected');
        const frames=targets();sides.hidden=frames.length!==2;
        if(!sides.hidden)sideButtons.forEach((b,i)=>{
            b.textContent=(i?'右框 · ':'左框 · ')+frames[i].photo.alt;
            b.setAttribute('aria-pressed',String(frames[i]===card));
        });
        slider.setAttribute('aria-label',(card.photo.alt||'画面')+(layout?'画框':'图片')+'缩放');
    }
    const joint=()=>!layout&&!!selected?.pair?.joint;
    let selected=null,start=null,baseline=null,timer,dirty=false,pinchOnly=false;
    slider.type='range';slider.min=50;slider.max=200;slider.setAttribute('aria-label','合照缩放');
    tray.hidden=true;
    function sync(p){
        fit.hidden=fill.hidden=!joint();slider.max=joint()?800:200;
        slider.value=Math.round(p.scale*100);percent.textContent=slider.value+'%';
    }
    function open(card){
        if(!card?.photo||!targets().includes(card))return;
        highlight(card);tray.hidden=false;sync(jointPose(state(card)));schedule();
    }
    function update(p){
        if(!selected||!targets().includes(selected)||(!layout&&selected.pair.photo!==selected.asset))return;
        if(joint())p=photoPose(p);
        const pose={photo:state(selected).photo,scale:p.scale,offsetX:p.offsetX,offsetY:p.offsetY};
        if(joint())pose.centered=true;
        state(selected).pose=pose;dirty=true;
        if(layout)renderLayout();else renderPose(selected,pose);
        sync(pose);
    }
    function commit(){if(dirty){dirty=false;save()}}
    function zoom(value,reset=false){
        if(!selected||points.size)return;
        const p=jointPose(state(selected));p.scale=Math.min(joint()?800:200,Math.max(50,value))/100;
        if(reset)p.offsetX=p.offsetY=0;
        update(p);commit();
    }
    function end(){
        clearTimeout(timer);points.clear();start=null;baseline=null;pinchOnly=false;commit();
    }
    function close(){
        end();highlight(null);tray.hidden=true;layout=false;
        hall.classList?.remove('frame-editing');
    }
    function rebase(){
        const mat=layout?selected.mount:selected.photo.parentElement;
        const scale=selected.layout?jointPose(selected.layout).scale:1;
        baseline={pose:jointPose(state(selected)),points:[...points.values()],
            width:layout?mat.offsetWidth:mat.clientWidth*scale,
            height:layout?mat.offsetHeight:mat.clientHeight*scale};
    }
    gap.oninput=()=>setGap(Number(gap.value));
    slider.oninput=()=>zoom(Number(slider.value));
    tray.append(button('−',()=>zoom(+slider.value-5)),slider,button('＋',()=>zoom(+slider.value+5)),percent,
        button('复位',()=>zoom(100,true)),button('完成',()=>{close();schedule()}));
    const pan=el("div",null,"pan-strip");
    for(const [label,x,y] of [["←",-2,0],["↑",0,-2],["↓",0,2],["→",2,0]]){
        const step=button(label,()=>{if(!selected||points.size)return;const p=jointPose(state(selected));update(joint()?{...p,offsetX:p.offsetX+x,offsetY:p.offsetY+y}:{...p,offsetX:Math.max(-60,Math.min(60,p.offsetX+x)),offsetY:Math.max(-40,Math.min(40,p.offsetY+y))});commit()});
        step.className="pan-step";pan.append(step);
    }
    const fit=button('看全',()=>zoom(100,true)),fill=button('铺满',()=>{
        if(!joint())return;
        const img=selected.photo,mat=img.parentElement;
        const ratio=img.naturalWidth*mat.clientHeight/(img.naturalHeight*mat.clientWidth);
        if(ratio>0&&Number.isFinite(ratio))zoom(Math.ceil(100*Math.max(ratio,1/ratio)),true);
    });
    if(pan.appendChild){pan.appendChild(fit);pan.appendChild(fill)}
    if(tray.appendChild)tray.appendChild(pan);
    hall.append(tray,sides,gapBar,angleBar);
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
        // Inner image movement is expressed in the rotated frame's local axes.
        const angle=layout?0:selected.layout?.angle||0;
        const a=localPoints(baseline.points,angle),b=localPoints([...points.values()],angle);
        let pose;
        if(joint()){
            const delta=k=>b.reduce((sum,v,i)=>sum+v[k]-a[i][k],0)/b.length;
            const dist=v=>Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y);
            pose={scale:baseline.pose.scale*(a.length===2&&dist(a)>1?dist(b)/dist(a):1),
                offsetX:baseline.pose.offsetX+100*delta('x')/Math.max(1,baseline.width),
                offsetY:baseline.pose.offsetY+100*delta('y')/Math.max(1,baseline.height)};
        }else pose=gesturePose(baseline.pose,a,b,baseline.width,baseline.height);
        if(pinchOnly&&points.size>1){pose.offsetX=baseline.pose.offsetX;pose.offsetY=baseline.pose.offsetY}
        update(pose);e.preventDefault();
    }
    function up(e){
        if(!points.delete(e.pointerId))return false;
        const consumed=!!baseline;
        if(!points.size)end();else if(selected){pinchOnly=false;rebase()}
        return consumed;
    }
    function cancel(e){if(points.has(e.pointerId))end()}
    wall.onpointermove=move;
    wall.oncontextmenu=e=>{if(center()?.frame.contains(e.target))e.preventDefault()};
    function begin(frameMode=false){
        if(points.size)return;
        const target=selected||targets()[0];if(!target)return;
        layout=frameMode;hall.classList?.toggle('frame-editing',layout);open(target);
    }
    return {down,up,cancel,close,editing:()=>!!selected,open:()=>begin(),layout:()=>begin(true)};
}

export function localPoints(points,angle){
    if(!angle)return points;
    const radians=angle*Math.PI/180,cos=Math.cos(radians),sin=Math.sin(radians);
    return points.map(({x,y})=>({x:x*cos+y*sin,y:y*cos-x*sin}));
}
