const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export function plaqueState(room,members){
    const key=JSON.stringify([...members].sort());
    const old=room.plateLayouts?.[key];
    return {key,x:old?.x??0,y:old?.y??0,size:old?.size??100,angle:old?.angle??0};
}
export function dragPlate(start,from,to,width,height){
    const delta=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
    const mid=a=>a.length===1?a[0]:{x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2};
    const a=mid(from),b=mid(to);
    const ratio=from.length===2&&delta(...from)>1?delta(...to)/delta(...from):1;
    return {...start,x:start.x+(b.x-a.x)*100/width,y:start.y+(b.y-a.y)*100/height,
        size:clamp(Math.round(start.size*ratio),50,200)};
}
export function plateEditor({hall,plaque,room,button,el,save,pause,resume}){
    const panel=el('div',null,'plate-controls'),actions=el('div',null,'plate-actions');
    const points=new Map();
    let record,owner,base,dirty=false;
    panel.hidden=true;panel.append(el('small','单指拖动名牌 · 双指缩放'));hall.append(panel);
    function control(label,min,max,field,unit){
        const row=el('div'),range=el('input'),out=el('output');
        range.type='range';range.min=min;range.max=max;range.step=1;
        range.setAttribute('aria-label','名牌'+label);
        function change(value){
            if(!record||points.size)return;
            record[field]=clamp(value,min,max);dirty=true;render();commit();
        }
        const less=button('−',()=>change(record[field]-1)),more=button('＋',()=>change(record[field]+1));
        less.setAttribute('aria-label',label+'减一');more.setAttribute('aria-label',label+'加一');
        row.append(el('span',label),less,range,more,out);panel.append(row);
        range.oninput=()=>change(Number(range.value));
        return ()=>{range.value=record[field];out.textContent=record[field]+unit};
    }
    const size=control('大小',50,200,'size','%'),angle=control('角度',-180,180,'angle','°');
    function render(){
        if(!record){plaque.style.removeProperty('transform');return}
        const {x,y,angle:deg,size:percent}=record;
        const w=hall.clientWidth,h=hall.clientHeight;
        let dx=x*w/100,dy=y*h/100;
        if(w&&h){
            const foot=plaque.parentElement;
            const cx=foot.offsetLeft+plaque.offsetLeft+plaque.offsetWidth/2;
            const cy=foot.offsetTop+plaque.offsetTop+plaque.offsetHeight/2;
            dx=clamp(dx,24-cx,w-24-cx);dy=clamp(dy,24-cy,h-24-cy);
            if(!panel.hidden&&dirty){record.x=100*dx/w;record.y=100*dy/h}
        }
        plaque.style.transform='translate('+dx+'px,'+dy+'px) rotate('+deg+'deg) scale('+percent/100+')';
        size();angle();
    }
    function commit(){
        if(!dirty||!record)return;
        const {key,...pose}=record;
        owner.plateLayouts??={};owner.plateLayouts[key]=pose;dirty=false;save();
    }
    function reset(patch){
        if(!record||points.size)return;
        Object.assign(record,patch);dirty=true;render();commit();
    }
    function close(){
        points.clear();base=null;commit();panel.hidden=true;
        hall.classList.remove('plate-editing');panel.classList.remove('dock-low');
    }
    function finish(){close();resume()}
    const entry=button('名牌',()=>{
        if(!record)return;
        pause();panel.hidden=false;hall.classList.add('plate-editing');render();
    });
    entry.title='拖动、缩放和旋转名牌';entry.hidden=true;
    actions.append(button('换边',()=>panel.classList.toggle('dock-low')),
        button('回正',()=>reset({angle:0})),button('复位',()=>reset({x:0,y:0,size:100,angle:0})),button('完成',finish));
    panel.append(actions);
    const xy=e=>({x:e.clientX,y:e.clientY});
    function rebase(){base={record:{...record},points:[...points.values()]}}
    hall.addEventListener('pointerdown',e=>{
        if(panel.hidden||panel.contains(e.target)||e.button!==0||points.size>=2)return;
        e.stopPropagation();e.preventDefault();
        hall.setPointerCapture(e.pointerId);points.set(e.pointerId,xy(e));rebase();
    },true);
    hall.addEventListener('pointermove',e=>{
        if(!points.has(e.pointerId))return;
        e.stopPropagation();points.set(e.pointerId,xy(e));
        record=dragPlate(base.record,base.points,[...points.values()],hall.clientWidth||1,hall.clientHeight||1);
        dirty=true;render();
    },true);
    function up(e){
        if(!points.delete(e.pointerId))return;
        e.stopPropagation();if(points.size)rebase();else commit();
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture'])hall.addEventListener(type,up,true);
    hall.addEventListener('click',e=>{
        if(!panel.hidden&&!panel.contains(e.target)){e.stopPropagation();e.preventDefault()}
    },true);
    if(typeof ResizeObserver!=='undefined'){
        const observer=new ResizeObserver(render);
        observer.observe(hall);observer.observe(plaque);observer.observe(plaque.parentElement);
    }
    function bind(members){
        close();owner=room();record=members?.length?plaqueState(owner,members):null;
        entry.hidden=!record;render();
    }
    return {entry,bind,close,finish,editing:()=>!panel.hidden};
}
