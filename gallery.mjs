export function neighbors(ids,index){
    if(!ids.length)return [];
    return (ids.length===1?[0]:[-2,-1,0,1,2]).map(slot=>({slot,id:ids[((index+slot)%ids.length+ids.length)%ids.length]}));
}
export function gallery({stage,win,el,button,settings,save,entries,current,name,profile,readAsset,select,visible,notify,thumbnail}){
    const hall=el('section',null,'louvre'),wall=el('div',null,'salon'),top=el('div',null,'museum-head'),foot=el('div',null,'museum-foot');
    let ids=[],focus='',cards=[],timer,drag,auto=false;
    const enter=button('画廊',()=>{if(!entries().length)return notify('先添加一个 user 人设。');settings.gallery=true;save();refresh()});
    stage.querySelector('.stage-top').append(enter);
    const exit=button('回镜',()=>leave()),play=button('巡展',()=>{auto=!auto;schedule()}),label=el('strong'),number=el('small');
    const prev=button('‹',()=>move(-1)),next=button('›',()=>move(1));
    prev.setAttribute('aria-label','上一幅');next.setAttribute('aria-label','下一幅');
    top.append(exit,el('span','卢 浮 宫'),play);
    const plaque=el('div');plaque.append(label,number);plaque.setAttribute('aria-live','polite');
    foot.append(prev,plaque,next);hall.append(top,wall,foot,el('small','左右滑动 · 轻触中央画作入镜','museum-tip'));stage.append(hall);
    hall.hidden=true;
    function dispose(c){c.dead=true;c.frame.remove();if(c.url)URL.revokeObjectURL(c.url)}
    function clear(){clearTimeout(timer);drag=null;cards.forEach(dispose);cards=[]}
    function leave(id){settings.gallery=false;save();auto=false;refresh();if(id)select(id)}
    function schedule(){
        clearTimeout(timer);play.textContent=auto?'暂停':'巡展';
        if(auto&&visible()&&!hall.hidden&&ids.length>1&&!document.hidden&&!drag)timer=setTimeout(()=>move(1),4800);
    }
    document.addEventListener('visibilitychange',schedule);
    function make(id,slot){
        const frame=button('',()=>{}),img=el('img'),c={id,slot,frame};
        frame.className='masterpiece';frame.setAttribute('aria-label',name(id));img.alt=name(id);img.draggable=false;
        const mat=el('span');mat.append(img);frame.append(mat);wall.append(frame);
        frame.onclick=e=>{if(!e.detail)c.slot?move(Math.sign(c.slot)):leave(id)};
        const cfg=profile(id),avatar='/User%20Avatars/'+encodeURIComponent(id);
        const loadAvatar=()=>{
            if(c.dead)return;
            img.onerror=()=>{img.onerror=null;const thumb=thumbnail(id);if(thumb)img.src=thumb};
            img.src=avatar;
        };
        if(cfg.image)readAsset(cfg.image).then(blob=>{
            if(c.dead)return;
            if(!blob)return loadAvatar();
            img.onerror=loadAvatar;img.src=c.url=URL.createObjectURL(blob);
            img.style.objectFit=cfg.fit;img.style.transform='translate('+cfg.offsetX+'%,'+cfg.offsetY+'%) scale('+cfg.scale+') scaleX('+(cfg.mirror?-1:1)+')';
        }).catch(loadAvatar);else loadAvatar();
        return c;
    }
    function paint(step=0){
        const i=ids.indexOf(focus),old=cards;
        cards=neighbors(ids,i).map(({slot,id})=>{
            const c=old.find(x=>x.slot===slot+step&&x.id===id) || make(id,slot);
            return {c,slot};
        });
        for(const c of old)if(!cards.some(x=>x.c===c))dispose(c);
        cards=cards.map(({c,slot})=>{
            c.slot=slot;c.frame.dataset.place=String(slot);c.frame.tabIndex=slot? -1:0;
            c.frame.setAttribute('aria-hidden',String(!!slot));return c;
        });
        label.textContent=name(focus);number.textContent=String(i+1).padStart(2,'0')+'   /   '+String(ids.length).padStart(2,'0');
        prev.disabled=next.disabled=play.disabled=ids.length<2;schedule();
    }
    function move(step){
        if(ids.length<2)return;
        focus=ids[(ids.indexOf(focus)+step+ids.length)%ids.length];paint(step);
    }
    wall.onpointerdown=e=>{
        if(e.button!==0||drag)return;
        drag={x:e.clientX,y:e.clientY,id:e.pointerId,card:cards.find(c=>c.frame.contains(e.target))};
        wall.setPointerCapture(e.pointerId);clearTimeout(timer);
    };
    wall.onpointerup=e=>{
        if(drag?.id!==e.pointerId)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y,c=drag.card;drag=null;
        if(Math.abs(dx)>32&&Math.abs(dx)>Math.abs(dy))move(dx<0?1:-1);
        else if(c&&Math.hypot(dx,dy)<10){if(c.slot)move(Math.sign(c.slot));else return leave(c.id)}
        schedule();
    };
    wall.onlostpointercapture=wall.onpointercancel=e=>{if(drag?.id===e.pointerId){drag=null;schedule()}};
    hall.onkeydown=e=>{if(e.key==='ArrowRight')move(1);if(e.key==='ArrowLeft')move(-1)};
    function refresh(){
        clear();ids=entries().map(x=>x.id);
        hall.hidden=!settings.gallery||!ids.length||!visible();win.classList.toggle('touring',!hall.hidden);
        if(hall.hidden){focus='';return}
        if(!ids.includes(focus))focus=ids.includes(current())?current():ids[0];
        paint();
    }
    return {refresh};
}
