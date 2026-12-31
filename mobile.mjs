import { gesturePose } from './core.mjs';

export function setupMobile({root,launch,settings,save,show,el,button,notify,getPose,putPose}) {
    const points=new Map();
    let drag=null,ignoreClick=false,baseline=null,target=null;
    function clampLaunch(){
        launch.classList.toggle('launcher-disabled',settings.launcherHidden===true);
        if(!settings.launcherPosition)return;
        const p=settings.launcherPosition,size=45;
        const x=Math.max(0,Math.min(Number(p.x)||0,innerWidth-size)),y=Math.max(0,Math.min(Number(p.y)||0,innerHeight-size));
        launch.style.left=x+'px';launch.style.top=y+'px';launch.style.right='auto';launch.style.bottom='auto';
    }
    launch.onpointerdown=e=>{if(e.button!==0)return;const r=launch.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false};ignoreClick=false;launch.setPointerCapture(e.pointerId)};
    launch.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>6)drag.moved=true;if(!drag.moved)return;settings.launcherPosition={x:drag.left+dx,y:drag.top+dy};clampLaunch()};
    launch.onpointerup=launch.onpointercancel=()=>{if(!drag)return;ignoreClick=drag.moved;if(drag.moved){const rect=launch.getBoundingClientRect();settings.launcherPosition={x:rect.left+22.5<innerWidth/2?8:Math.max(0,innerWidth-53),y:Math.max(0,Math.min(rect.top,innerHeight-45))};clampLaunch();save()}drag=null};
    launch.onclick=()=>{if(ignoreClick){ignoreClick=false;return}show()};
    const apply=(figure,p)=>{figure.style.setProperty('--scale',p.scale);figure.style.setProperty('--x',p.offsetX+'%');figure.style.setProperty('--y',p.offsetY+'%');figure.style.setProperty('--mirror',p.mirror?-1:1)};
    function rebase(){if(!target||!points.size)return;baseline={pose:getPose(target),points:[...points.values()],width:target.clientWidth,height:target.clientHeight}}
    const stage=root.querySelector('.stage'),main=root.querySelector('.actor.main');
    const tray=el('div',null,'pose-tray'),slider=el('input'),value=el('output');
    const toggle=button('调整',()=>{if(tray.hidden)openTray(main);else closeTray()});
    root.querySelector('.stage-top').insertBefore(toggle,root.querySelector('[data-action=reflect]'));
    let selected=null,timer,unlocked=false;
    slider.type='range';slider.min=50;slider.max=200;slider.setAttribute('aria-label','图片缩放');
    function sync(p){slider.value=Math.round(p.scale*100);value.textContent=slider.value+'%'}
    function closeTray(){end();stage.classList.remove('home-adjusting');tray.hidden=true;selected=null;toggle.setAttribute('aria-expanded','false')}
    function openTray(f){stage.classList.add('home-adjusting');selected=f;sync(getPose(f));tray.hidden=false;toggle.setAttribute('aria-expanded','true')}
    function adjust(percent,reset=false){
        if(!selected||target)return;
        const pose={...getPose(selected),scale:Math.max(50,Math.min(200,percent))/100};
        if(reset)Object.assign(pose,{offsetX:0,offsetY:0});
        apply(selected,pose);putPose(selected,pose,true);sync(pose);
    }
    slider.oninput=()=>adjust(Number(slider.value));
    tray.append(button('−',()=>adjust(+slider.value-5)),slider,button('＋',()=>adjust(+slider.value+5)),value,button('复位',()=>adjust(100,true)),button('完成',closeTray));
    const pan=el('div',null,'home-pan');
    for(const [symbol,label,dx,dy] of [['←','左',-2,0],['↑','上',0,-2],['↓','下',0,2],['→','右',2,0]]){
        const step=button(symbol,()=>{
            if(!selected||target)return;
            const pose=gesturePose(getPose(selected),[{x:0,y:0}],[{x:dx,y:dy}],100,100);
            apply(selected,pose);putPose(selected,pose,true);sync(pose);
        });
        step.setAttribute('aria-label','图片向'+label+'移动');pan.append(step);
    }
    pan.append(el('span','拖动图片调整位置'));
    tray.append(pan);
    stage.append(tray);closeTray();
    function end(){
        clearTimeout(timer);
        if(target&&baseline)putPose(target,getPose(target),true);
        points.clear();target=null;baseline=null;unlocked=false;
    }
    for(const figure of root.querySelectorAll('.actor')){
        // Keep the pointer target fixed while the entire uncropped image moves.
        const img=figure.querySelector('img'),surface=el('div',null,'home-surface');
        img.before(surface);surface.append(img);img.draggable=false;
        function fit(){
            const w=figure.clientWidth,h=figure.clientHeight;
            if(!w||!h||!img.naturalWidth||!img.naturalHeight)return;
            const cover=getComputedStyle(img).objectFit==='cover';
            const ratio=img.naturalWidth*h/(img.naturalHeight*w);
            img.style.width=(cover?Math.max(1,ratio)*100:100)+'%';
            img.style.height=(cover?Math.max(1,1/ratio)*100:100)+'%';
        }
        img.addEventListener('load',fit);
        if(typeof ResizeObserver!=='undefined')new ResizeObserver(fit).observe(figure);
        figure.oncontextmenu=e=>e.preventDefault();
        figure.onpointerdown=e=>{
            if(e.button!==0||target&&target!==figure||points.size>=2)return;
            target=figure;points.set(e.pointerId,{x:e.clientX,y:e.clientY});
            figure.setPointerCapture(e.pointerId);e.preventDefault();clearTimeout(timer);
            if(!tray.hidden){unlocked=true;openTray(figure);rebase();return}
            if(points.size===2){rebase();return}
            timer=setTimeout(()=>{unlocked=true;rebase();openTray(figure)},450);
        };
        figure.onpointermove=e=>{
            if(target!==figure||!points.has(e.pointerId))return;
            const start=points.get(e.pointerId);
            if(!baseline){
                if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>9)end();
                return;
            }
            points.set(e.pointerId,{x:e.clientX,y:e.clientY});
            const p=gesturePose(baseline.pose,baseline.points,[...points.values()],baseline.width,baseline.height);
            if(!unlocked){p.offsetX=baseline.pose.offsetX;p.offsetY=baseline.pose.offsetY}
            putPose(figure,p,false);apply(figure,p);if(selected===figure)sync(p);e.preventDefault();
        };
        figure.onpointerup=e=>{
            if(!points.delete(e.pointerId))return;
            if(points.size&&unlocked)rebase();else end();
        };
        figure.onpointercancel=figure.onlostpointercapture=e=>{if(points.has(e.pointerId))end()};
    }
    function controls(parent){
        parent.append(el('h4','手机操作'),el('p','长按立绘后拖动，双指缩放，也可点首页「调整」直接拖动或用方向键微调；悬浮镜按钮拖动后会自动贴边。','hint'));
        const row=el('label',null,'field'),input=el('input');input.type='checkbox';input.checked=settings.launcherHidden===true;input.onchange=()=>{settings.launcherHidden=input.checked;save();clampLaunch();notify(input.checked?'悬浮入口已隐藏，可从扩展设置重新打开。':'悬浮入口已显示。')};row.append(input,el('span','隐藏悬浮入口'));parent.append(row,button('重置悬浮入口位置',()=>{delete settings.launcherPosition;launch.style.left='';launch.style.top='';launch.style.right='';launch.style.bottom='';save();clampLaunch();notify('悬浮入口位置已重置。')}));
    }
    addEventListener('resize',clampLaunch);clampLaunch();
    function resetLauncher(){
        launch.style.removeProperty('left');launch.style.removeProperty('top');
        launch.style.removeProperty('right');launch.style.removeProperty('bottom');
        ignoreClick=false;drag=null;clampLaunch();
    }
    return {controls,apply,cancelGesture:()=>{end();closeTray()},resetLauncher};
}
