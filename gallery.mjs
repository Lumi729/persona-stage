export function exhibition(all,order){
    const available=new Set(all);
    return Array.isArray(order)?[...new Set(order)].filter(id=>available.has(id)):[...available];
}
export function relocate(list,id,index){
    const result=list.filter(x=>x!==id);
    if(list.includes(id))result.splice(Math.max(0,index),0,id);
    return result;
}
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
    const editor=el('section',null,'curator'),list=el('div',null,'catalogue'),count=el('strong'),search=el('input');
    const arrange=button('布展',openEditor);
    top.insertBefore(arrange,play);
    editor.hidden=true;hall.append(editor);
    let draft=[],automatic=false;
    const cancelSort=bindSort(list,(id,destination)=>{
        const scroll=list.scrollTop;
        draft=relocate(draft,id,draft.indexOf(destination));automatic=false;
        drawList();list.scrollTop=scroll;
    });
    const allIds=()=>entries().map(x=>x.id);
    function openEditor(){
        clearTimeout(timer);draft=ids.slice();automatic=!Array.isArray(settings.galleryOrder);
        search.value='';editor.hidden=false;drawList();list.scrollTop=0;
        for(const node of [top,wall,foot])node.inert=true;
    }
    function closeEditor(){
        cancelSort();
        editor.hidden=true;list.replaceChildren();
        for(const node of [top,wall,foot])node.inert=false;
    }
    function drawList(){
        cancelSort();
        const selected=new Set(draft),query=search.value.trim().toLowerCase();
        count.textContent=automatic?'全部 · 自动收录':'已选 '+draft.length+' 幅';
        const rows=[],available=allIds().filter(id=>!selected.has(id));
        const items=[...draft,...available];
        for(const [i,id] of items.entries()){
            const title=name(id),chosen=selected.has(id);
            if(query&&!((title+' '+id).toLowerCase().includes(query)))continue;
            const row=el('div',null,'art-row'),pick=el('label'),box=el('input'),img=el('img');
            img.draggable=false;img.alt='';img.loading='lazy';img.src=thumbnail(id)||'/User%20Avatars/'+encodeURIComponent(id);
            box.type='checkbox';box.checked=chosen;
            box.onchange=()=>{
                automatic=false;draft=box.checked?[...draft,id]:draft.filter(x=>x!==id);drawList();
            };
            pick.append(box,img,el('span',title));row.append(pick);
            if(chosen){
                row.classList.add('sortable');
                pick.insertBefore(el('span','⠿','art-grip'),img);
                const jump=button(String(i+1),()=>{
                    const input=el('input');input.type='number';input.min=1;input.max=draft.length;input.value=i+1;
                    input.setAttribute('aria-label','目标序号');jump.replaceWith(input);
                    input.onchange=()=>{if(input.value&&input.checkValidity())moveTo(Number(input.value)-1)};
                    input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
                    input.onblur=()=>{if(input.isConnected)input.replaceWith(jump)};
                    input.focus();input.select();
                });
                function moveTo(pos){
                    automatic=false;draft=relocate(draft,id,pos);drawList();
                    const target=[...list.children].find(r=>r.dataset.id===id);
                    target?.scrollIntoView?.({block:'nearest'});
                }
                jump.setAttribute('aria-label',title+'，第 '+(i+1)+' 幅，修改序号');
                const up=button('↑',()=>moveTo(i-1)),down=button('↓',()=>moveTo(i+1));
                up.disabled=i===0;down.disabled=i===draft.length-1;
                up.setAttribute('aria-label','上移'+title);down.setAttribute('aria-label','下移'+title);
                row.append(jump,up,down);
            }
            row.dataset.id=id;rows.push(row);
        }
        list.replaceChildren(...(rows.length?rows:[el('p','没有匹配的人设')]));
    }
    search.type='search';search.placeholder='搜索人设';search.oninput=drawList;
    const tools=el('div'),actions=el('div');
    tools.append(button('全选',()=>{automatic=false;draft=exhibition(allIds(),[...draft,...allIds()]);drawList()}),
        button('清空',()=>{automatic=false;draft=[];drawList()}),
        button('恢复默认',()=>{automatic=true;draft=exhibition(allIds());drawList()}));
    actions.append(button('取消',()=>{closeEditor();schedule()}),button('保存布展',()=>{
        if(automatic)delete settings.galleryOrder;
        else settings.galleryOrder=exhibition(allIds(),draft);
        focus=draft[0]||'';save();closeEditor();refresh();
    }));
    editor.append(count,search,tools,el('small','长按头像或名字拖动排序 · 点序号可直接改位置'),list,actions);
    function dispose(c){c.dead=true;c.frame.remove();if(c.url)URL.revokeObjectURL(c.url)}
    function clear(){clearTimeout(timer);drag=null;cards.forEach(dispose);cards=[]}
    function leave(id){settings.gallery=false;save();auto=false;refresh();if(id)select(id)}
    function schedule(){
        clearTimeout(timer);play.textContent=auto?'暂停':'巡展';
        if(editor.hidden&&auto&&visible()&&!hall.hidden&&ids.length>1&&!document.hidden&&!drag)timer=setTimeout(()=>move(1),4800);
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
    hall.onkeydown=e=>{if(!editor.hidden)return;if(e.key==='ArrowRight')move(1);if(e.key==='ArrowLeft')move(-1)};
    function refresh(){
        clear();
        const all=allIds();
        ids=exhibition(all,settings.galleryOrder);
        hall.hidden=!settings.gallery||!all.length||!visible();win.classList.toggle('touring',!hall.hidden);
        if(hall.hidden){closeEditor();focus='';return}
        if(!editor.hidden){draft=exhibition(all,automatic?null:draft);drawList()}
        if(ids.length<2)auto=false;
        hall.querySelector('.museum-tip').textContent=ids.length?'左右滑动 · 轻触中央画作入镜':'点「布展」选择人设';
        if(!ids.length){
            focus='';label.textContent='暂未布展';number.textContent='0 / 0';
            prev.disabled=next.disabled=play.disabled=true;schedule();return;
        }
        if(!ids.includes(focus))focus=!Array.isArray(settings.galleryOrder)&&ids.includes(current())?current():ids[0];
        paint();
    }
    return {refresh};
}

// Keep native scrolling until a stationary hold. Touch listeners are registered
// before the gesture so the first move after the hold can cancel scrolling.
export function bindSort(list,drop){
    let hold,blockClick=false;
    function mark(row,cls){
        if(hold.mark===row&&hold.cls===cls)return;
        if(hold.mark)hold.mark.classList.remove(hold.cls);
        hold.mark=row;hold.cls=cls;
        if(row)row.classList.add(cls);
    }
    function update(){
        const h=hold,rect=list.getBoundingClientRect();
        const scroll=list.scrollTop-h.scroll;
        const y=Math.max(rect.top,Math.min(rect.bottom,h.y));
        const dy=y-h.start+scroll;
        h.row.style.transform='translateY('+dy+'px)';
        const center=h.mid+dy;
        let index=h.from;
        while(index<h.rows.length-1&&center>=h.centers[index+1])index++;
        while(index>0&&center<=h.centers[index-1])index--;
        h.to=index;
        mark(index===h.from?null:h.rows[index],index>h.from?'drop-after':'drop-before');
    }
    function tick(){
        const h=hold;if(!h?.active)return;
        const r=list.getBoundingClientRect(),edge=Math.min(46,r.height/4);
        const speed=Math.max(-12,Math.min(12,Math.max(0,h.y-r.bottom+edge)/4-Math.max(0,r.top+edge-h.y)/4));
        if(speed&&h.moved){
            const old=list.scrollTop;
            list.scrollTop=Math.max(0,Math.min(h.limit,old+speed));
            if(old!==list.scrollTop)update();
        }
        h.frame=requestAnimationFrame(tick);
    }
    function finish(commit=false){
        const h=hold;if(!h)return;
        clearTimeout(h.timer);
        if(h.active){
            cancelAnimationFrame(h.frame);mark(null,'');
            h.row.classList.remove('lifting');h.row.style.removeProperty('transform');
            blockClick=true;
        }
        hold=null;
        if(h.capture?.hasPointerCapture?.(h.id))h.capture.releasePointerCapture(h.id);
        if(commit&&h.active&&h.from!==h.to)drop(h.row.dataset.id,h.rows[h.to].dataset.id);
    }
    function start(target,point,id,mouse){
        finish();blockClick=false;
        const row=target.closest('.sortable');
        if(!row||target.closest('button,input'))return;
        const h=hold={row,id,mouse,x:point.clientX,start:point.clientY,y:point.clientY,scroll:list.scrollTop};
        h.timer=setTimeout(()=>{
            if(!row.isConnected||list.scrollTop!==h.scroll)return finish();
            h.rows=[...list.querySelectorAll('.sortable')];
            h.from=h.to=h.rows.indexOf(row);
            if(h.rows.length<2||h.from<0)return finish();
            h.centers=h.rows.map(r=>{const b=r.getBoundingClientRect();return b.top+b.height/2});
            h.mid=h.centers[h.from];h.limit=Math.max(0,list.scrollHeight-list.clientHeight);
            h.active=true;row.classList.add('lifting');tick();
        },400);
    }
    function move(p){
        const h=hold;
        if(!h.active){if(Math.hypot(p.clientX-h.x,p.clientY-h.start)>8)finish();return}
        h.y=p.clientY;h.moved=true;update();
    }
    list.addEventListener('touchstart',e=>{
        if(e.touches.length!==1)return finish();
        const p=e.touches[0];start(e.target,p,p.identifier,false);
    },{passive:true});
    list.addEventListener('touchmove',e=>{
        if(!hold||hold.mouse)return;
        if(e.touches.length!==1||e.touches[0].identifier!==hold.id)return finish();
        if(hold.active){if(!e.cancelable)return finish();e.preventDefault()}
        move(e.touches[0]);
    },{passive:false});
    list.addEventListener('touchend',e=>{
        if(!hold||hold.mouse)return;
        if(hold.active&&e.cancelable)e.preventDefault();
        finish(true);
    },{passive:false});
    list.ontouchcancel=()=>finish();
    list.onpointerdown=e=>{
        if(e.pointerType==='touch'||e.button!==0)return;
        start(e.target,e,e.pointerId,true);
        if(hold){hold.capture=e.target;e.target.setPointerCapture(e.pointerId)}
    };
    list.onpointermove=e=>{if(hold?.mouse&&hold.id===e.pointerId)move(e)};
    list.onpointerup=e=>{if(hold?.mouse&&hold.id===e.pointerId)finish(true)};
    list.onpointercancel=list.onlostpointercapture=e=>{if(hold?.mouse&&hold.id===e.pointerId)finish()};
    list.oncontextmenu=e=>{if(e.target.closest('.sortable'))e.preventDefault()};
    list.addEventListener('click',e=>{if(blockClick&&e.detail){e.preventDefault();e.stopImmediatePropagation();blockClick=false}},true);
    return ()=>finish();
}
