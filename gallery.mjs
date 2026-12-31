import {plateEditor} from './plaque.mjs?v=0428';
import {frameState,applyFrames,applyJoint,jointPose,jointEditor,portraitState} from './joint-pose.mjs?v=0431';
import {createAlbum,setHallPhoto} from './album.mjs?v=0435';
import {createRooms,worksFor,isChar,pairKey,portraitUrl,characterList} from './rooms.mjs?v=0428';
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
export function shelfPairs(groups,focus){
    const pairs=new Map();
    for(const [id,members] of groups){
        if(members.length!==2)continue;
        const key=pairKey(members);
        if(!pairs.has(key)||id===focus)pairs.set(key,{id,members});
    }
    return [...pairs.values()];
}
export function gallery({getContext,stage,win,el,button,settings,save,entries:users,current,name:userName,profile,readAsset,select,visible,notify,thumbnail:userThumb,characters=()=>[],charThumb=()=>null,illustrator,journal,write,storeAsset,deleteAsset,pauseTheme}){
    let chars=new Map();
    const entries=()=>room().duo?[...users(),...chars.values()]:users();
    const name=id=>isChar(id)?chars.get(id)?.name||id.slice(5):userName(id);
    const thumbnail=id=>isChar(id)?charThumb(id.slice(5))||portraitUrl(id):userThumb(id);
    const pairConfig=m=>m?.length===2?room().pairs?.[pairKey(m)]||{}:{};
    const hall=el('section',null,'louvre'),wall=el('div',null,'salon'),top=el('div',null,'museum-head'),foot=el('div',null,'museum-foot');
    let ids=[],focus='',cards=[],timer,drag,auto=false;
    const enter=button('画廊',()=>{if(!users().length&&!characters().length)return notify('先添加一个 user 人设。');settings.gallery=true;save();refresh()});
    stage.querySelector('.stage-top').append(enter);
    const exit=button('回镜',()=>leave()),play=button('巡展',()=>{if(ids.length<2)return notify(room().duo?'巡展需要至少两对人物':'巡展需要至少两幅画');auto=!auto;schedule()}),label=el('strong'),number=el('small');
    const prev=button('‹',()=>move(-1)),next=button('›',()=>move(1));
    prev.setAttribute('aria-label','上一幅');next.setAttribute('aria-label','下一幅');
    top.append(exit,el('span','卢 浮 宫'),play);
    const plaque=el('div');plaque.append(label,number);plaque.setAttribute('aria-live','polite');
    foot.append(plaque);hall.append(top,wall,foot,el('small','左右滑动 · 轻触中央画作入镜','museum-tip'));stage.append(hall);
    hall.hidden=true;
    let lastRoom='',groups=new Map(),immersive=false,priorAuto=false,sceneVersion=0,sceneUrls=[];
    const manager=createRooms({settings,save,el,button,entries,name,hall,win,refresh,notify,readAsset,storeAsset,deleteAsset,pauseTheme,onPause:()=>{pose.close();drag=null;stopTour()}});
    const room=manager.room;
    const roomsButton=button('展厅',()=>manager.open(focus)),full=button('沉浸',()=>immerse(true));
    const strip=el('div',null,'hall-controls'),inscription=el('small',null,'inscription');
    strip.append(roomsButton,manager.sound,full);hall.insertBefore(strip,wall);plaque.insertBefore(inscription,number);
    const center=()=>cards.find(c=>c.slot===0);
    const frames=c=>c?.photo?[c]:c?.portraits||[];
    const targets=()=>frames(center());
    const pose=jointEditor({hall,wall,el,button,save,schedule,center,targets,renderLayout(){
        for(const card of cards)if(card.id===center()?.id)applyFrames(frames(card));
    },renderPose(card,p){
        for(const c of cards)for(const target of frames(c)){
            if(target.pair===card.pair||(card.pair.key&&target.pair.key===card.pair.key))
                applyJoint(target.photo,p,target.mirror);
        }
    }});
    const scaleButton=button('缩放',()=>pose.open());
    scaleButton.title='调整框内图片';
    const plate=plateEditor({settings,readAsset,storeAsset,deleteAsset,notify,hall,plaque,room,button,el,save,pause(){
        pose.close();drag=null;stopTour();
    },resume:schedule});
    scaleButton.hidden=true;const layoutButton=button('画框',()=>pose.layout());strip.append(plate.entry,layoutButton,scaleButton);
    function syncZoom(){layoutButton.hidden=scaleButton.hidden=!targets().length}
    async function cover(members,itemId,asset,albumId){
        const target=room(),key=pairKey(members);
        const valid=()=>album.isOpen()&&room()===target&&pairKey(groups.get(focus)||[])===key;
        const archived=await setHallPhoto({albumId,room:target,members,itemId,asset,settings,save,readAsset,storeAsset,deleteAsset,valid});
        if(valid()){
            const currentLook=target.looks?.find(l=>'look:'+l.id===focus);
            if(currentLook){currentLook.joint=true;save()}
            auto=false;refresh();
            notify(archived?'已设为本厅合照，原合照已保留在相册。':'已设为本厅合照。');
        }
    }
    const album=createAlbum({getContext,cover,illustrator,journal,hall,settings,save,el,button,name,notify,readAsset,storeAsset,deleteAsset,write,done:schedule});
    function openShelf(){
        pose.close();drag=null;
        const currentRoom=room(),members=groups.get(focus);
        if(!currentRoom.duo||members?.length!==2){
            manager.open(focus);
            return notify(currentRoom.duo?'本厅还没有可用配对，请先加入 User 和 Char。':'请在展厅列表选择要打开的双人厅。');
        }
        stopTour(true);
        if(currentRoom.albumFocus!==focus){currentRoom.albumFocus=focus;save()}
        const choices=shelfPairs(groups,focus);
        album.open(members,pairConfig(members),{
            title:currentRoom.title,focus,choices,
            select(id){
                if(currentRoom!==room()||!groups.has(id)||!album.isOpen())return;
                focus=id;paint();openShelf();
            }
        });
    }
    const book=button('纪念册',openShelf);
    stage.querySelector('.stage-top').append(button('纪念册',()=>{settings.gallery=true;save();refresh();book.click()}));book.hidden=true;strip.insertBefore(book,manager.sound);
    const scenery=el('div',null,'hall-scenery'),veil=el('div',null,'hall-veil');
    hall.append(scenery,veil);
    function scene(){
        const version=++sceneVersion;
        for(const url of sceneUrls)URL.revokeObjectURL(url);
        sceneUrls=[];
        for(const [layer,key] of [[scenery,'back'],[veil,'decor']]){
            layer.style.backgroundImage='';
            const asset=room()[key]||settings.wholeTheme?.[key]||room().themePack?.[key];if(hall.hidden||!asset)continue;
            readAsset(asset).then(blob=>{
                if(!blob||version!==sceneVersion)return;
                const url=URL.createObjectURL(blob);sceneUrls.push(url);
                layer.style.backgroundImage='url("'+url+'")';
            }).catch(()=>{});
        }
    }
    function immerse(value){
        if(immersive===value)return;
        pose.close();drag=null;
        immersive=value;win.classList.toggle('immersive',value);
        if(value){priorAuto=auto;auto=ids.length>1;manager.play();notify('轻触画面退出沉浸')}
        else{auto=priorAuto;manager.stop()}
        schedule();
    }
    hall.addEventListener('click',e=>{if(immersive&&e.target!==full&&!wall.contains(e.target)&&!e.target.closest('.joint-tray,.joint-sides,.frame-gap'))immerse(false)});
    hall.tabIndex=-1;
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
        pose.close();drag=null;
        stopTour();draft=exhibition(allIds(),room().order);automatic=!Array.isArray(room().order)&&!room().duo;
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
        count.textContent=room().duo?'双人 · '+Math.floor(draft.length/2)+' 对'+(draft.length%2?' · 1 人待配对':''):automatic?'全部 · 自动收录':'已选 '+draft.length+' 幅';
        const rows=[],available=allIds().filter(id=>!selected.has(id));
        const items=[...draft,...available];
        for(const [i,id] of items.entries()){
            const title=(room().duo?(isChar(id)?'Char · ':'User · '):'')+name(id),chosen=selected.has(id);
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
                if(room().duo){
                    row.classList.add(i%2?'pair-end':'pair-start');
                    pick.querySelector('span').textContent=(Math.floor(i/2)+1)+(i%2?'B · ':'A · ')+title;
                }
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
    search.type='search';search.placeholder='搜索名字、User 或 Char';search.oninput=drawList;
    const tools=el('div'),actions=el('div');
    tools.append(button('全选',()=>{automatic=false;draft=exhibition(allIds(),[...draft,...allIds()]);drawList()}),
        button('清空',()=>{automatic=false;draft=[];drawList()}),
        button('恢复默认',()=>{automatic=!room().duo;draft=exhibition(allIds());drawList()}));
    actions.append(button('取消',()=>{closeEditor();schedule()}),button('保存布展',()=>{
        if(automatic)delete room().order;
        else room().order=exhibition(allIds(),draft);
        focus=draft[0]||'';save();closeEditor();refresh();
    }));
    editor.append(count,search,tools,el('small','长按头像或名字拖动排序 · 点序号可直接改位置'),list,actions);
    function dispose(c){c.dead=true;c.frame.remove();for(const url of c.urls)URL.revokeObjectURL(url)}
    function clear(){stopTour(true);plate.close();pose.close();stopTour();drag=null;cards.forEach(dispose);cards=[]}
    function leave(id){
        const group=groups.get(id);
        if(id&&(group?.some(isChar)||pairConfig(group).joint)){
            immerse(true);auto=false;schedule();return;
        }
        settings.gallery=false;save();auto=false;refresh();if(id)select(group?.[0]||id,group?.[1])}
    let phase=0,lastTick=0;
    function stopTour(reset=false){
        if(timer!=null)cancelAnimationFrame(timer);
        timer=null;lastTick=0;
        if(reset){
            phase=0;
            for(const {frame} of cards)for(const prop of ['transform','opacity','filter','transition','z-index'])frame.style.removeProperty(prop);
        }
    }
    function canTour(){
        return auto&&!plate.editing()&&!pose.editing()&&editor.hidden&&!manager.isOpen()&&!album.isOpen()&&visible()&&!hall.hidden&&ids.length>1&&!document.hidden&&!drag;
    }
    function glide(){
        for(const {slot,frame} of cards){
            const x=slot-phase,d=Math.abs(x);
            Object.assign(frame.style,{transition:'none',
                transform:'translateX('+(x*104)+'%) rotateY('+(-x*18)+'deg) scale('+(1-.16*d)+')',
                opacity:String(Math.max(0,Math.min(1,(1.75-d)*2))),
                filter:'brightness('+(1-.26*d)+')',zIndex:d<=.5?'2':'1'});
        }
    }
    function tick(now){
        timer=null;
        if(!canTour()){lastTick=0;return}
        if(lastTick)phase+=Math.min(100,now-lastTick)/7800;
        lastTick=now;
        if(phase>=.5){
            phase-=1;focus=ids[(ids.indexOf(focus)+1)%ids.length];paint(1);
        }
        glide();
        if(timer==null)timer=requestAnimationFrame(tick);
    }
    function schedule(){
        play.textContent=auto?'暂停':phase?'继续':'巡展';
        if(!canTour()){stopTour();return}
        if(timer==null)timer=requestAnimationFrame(tick);
    }
    document.addEventListener('visibilitychange',schedule);
    function make(id,slot){
        const frame=button('',()=>{}),c={id,slot,frame,urls:[]};
        const members=groups.get(id);
        frame.className='masterpiece';frame.setAttribute('aria-label',members.map(name).join(' × '));
        wall.append(frame);
        frame.onclick=e=>{if(!e.detail)immersive?immerse(false):c.slot?move(Math.sign(c.slot)):leave(id)};
        const pair=pairConfig(members);
        const split=()=>{for(const member of members)portrait(c,member);applyFrames(c.portraits);syncZoom()};
        if(pair.joint&&pair.photo&&!room().looks?.some(l=>'look:'+l.id===id&&!l.joint)){
            readAsset(pair.photo).then(blob=>{
                if(c.dead)return;
                if(!blob){split();return}
                const mount=el('span',null,'art-mount'),mat=el('span'),img=el('img');
                img.alt=members.map(name).join(' × ');img.draggable=false;
                img.onerror=()=>{if(!c.dead){if(center()===c)pose.close();c.photo=null;mount.remove();frame.classList.remove('joint');syncZoom();split();schedule()}};
                img.src=URL.createObjectURL(blob);c.urls.push(img.src);
                mat.append(img);mount.append(mat);frame.append(mount);frame.classList.add('joint');
                c.photo=img;c.asset=pair.photo;c.pair=pair;
                c.mount=mount;c.layout=frameState(room(),members,null);applyFrames([c]);
                applyJoint(img,jointPose(pair));syncZoom();
                overlayFrame(c,mount,pair.jointFrame||settings.wholeTheme?.jointFrame||room().themePack?.jointFrame);
            }).catch(()=>{if(!c.dead)split()});
        }else split();
        return c;
    }
    function overlayFrame(c,mount,asset){
        if(asset)readAsset(asset).then(blob=>{
            if(!blob||c.dead)return;
            const overlay=el('img',null,'frame-art');overlay.alt='';
            overlay.src=URL.createObjectURL(blob);c.urls.push(overlay.src);
            mount.classList.add('custom-frame');mount.append(overlay);
        }).catch(()=>{});
    }
    function portrait(c,id){
        const img=el('img'),mat=el('span'),mount=el('span',null,'art-mount'),config=manager.art(id);
        manager.decorate(mount,config);img.alt=name(id);img.draggable=false;
        mat.append(img);mount.append(mat);c.frame.append(mount);
        overlayFrame(c,mount,config.frame||settings.wholeTheme?.frame||room().themePack?.frame);
        const look=room().looks?.find(l=>'look:'+l.id===c.id);
        const outfit=look&&settings.wardrobes?.[id]?.outfits?.find(o=>o.id===look.outfit);
        const cfg=look?.members[1]===id&&look.image?{image:look.image,fit:'cover'}:outfit||(isChar(id)?{}:profile(id)),avatar=portraitUrl(id);
        const layoutMembers=look?[...look.members,c.id]:groups.get(c.id);
        const state=portraitState(room(),layoutMembers,id,cfg);
        const target={mount,layout:frameState(room(),layoutMembers,id),photo:img,pair:state,asset:state.photo,mirror:!!(cfg.image&&cfg.mirror)};
        (c.portraits??=[]).push(target);
        applyJoint(img,jointPose(state),target.mirror);
        const loadAvatar=()=>{
            if(c.dead)return;
            img.onerror=()=>{img.onerror=null;const thumb=thumbnail(id);if(thumb)img.src=thumb};
            img.src=avatar;
        };
        if(cfg.image)readAsset(cfg.image).then(blob=>{
            if(c.dead)return;
            if(!blob)return loadAvatar();
            img.onerror=loadAvatar;img.src=URL.createObjectURL(blob);c.urls.push(img.src);
            img.style.objectFit=cfg.fit;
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
        syncZoom();
        const members=groups.get(focus);
        label.textContent=members.map(name).join(' × ');
        const pair=pairConfig(members);
        const caption=[pair.relation,pair.anniversary].filter(Boolean).join(' · ');
        inscription.textContent=[caption,pair.line,members.map(id=>manager.art(id).text).filter(Boolean).join(' · ')].filter(Boolean).join('\n');
        hall.querySelector('.museum-tip').textContent='左右滑动 · 长按调整照片';
        number.textContent=String(i+1).padStart(2,'0')+'   /   '+String(ids.length).padStart(2,'0');
        plate.bind(members);
        prev.disabled=next.disabled=ids.length<2;play.disabled=false;schedule();
    }
    function move(step){
        if(plate.editing()||ids.length<2)return;
        stopTour(true);pose.close();drag=null;focus=ids[(ids.indexOf(focus)+step+ids.length)%ids.length];paint(step);
    }
    wall.onpointerdown=e=>{
        if(e.button!==0)return;
        const card=cards.find(c=>c.frame.contains(e.target));
        const framesHere=frames(card);
        const target=framesHere.length===1?framesHere[0]:framesHere.find(x=>x.mount.contains(e.target));
        if((!drag||drag.card===center())&&pose.down(e,target)){drag=null;stopTour();return}
        if(drag||pose.editing())return;
        drag={x:e.clientX,y:e.clientY,id:e.pointerId,card};
        wall.setPointerCapture(e.pointerId);stopTour();
    };
    wall.onpointerup=e=>{
        if(pose.up(e)){drag=null;return}
        if(drag?.id!==e.pointerId)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y,c=drag.card;drag=null;
        if(Math.abs(dx)>32&&Math.abs(dx)>Math.abs(dy))move(dx<0?1:-1);
        else if(immersive&&Math.hypot(dx,dy)<10)return immerse(false);
        else if(c&&Math.hypot(dx,dy)<10){if(c.slot)move(Math.sign(c.slot));else return leave(c.id)}
        schedule();
    };
    wall.onlostpointercapture=wall.onpointercancel=e=>{pose.cancel(e);if(drag?.id===e.pointerId){drag=null;schedule()}};
    hall.onkeydown=e=>{if(plate.editing()){if(e.key==='Escape')plate.finish();return}if(pose.editing()){if(e.key==='Escape'){pose.close();schedule()}return}if(!editor.hidden||manager.isOpen()||album.isOpen())return;if(e.key==='Escape')immerse(false);if(e.key==='ArrowRight')move(1);if(e.key==='ArrowLeft')move(-1)};
    function refresh(){
        if(album.isOpen())album.close();
        clear();
        if(settings.gallery&&visible())chars=characterList(characters());
        const all=allIds();
        if(lastRoom!==room().key){focus='';lastRoom=room().key}
        groups=new Map(worksFor(all,room()).map(pair=>[pair[0],pair]));
        if(room().duo)for(const l of room().looks||[])if(l.members.every(id=>all.includes(id)))groups.set('look:'+l.id,l.members);
        ids=[...groups.keys()];book.hidden=false;
        hall.dataset.skin=room().skin||'classic';hall.classList.toggle('diptych',!!room().duo);
        top.querySelector('span').textContent=room().title;
        roomsButton.textContent='展厅';
        hall.hidden=!settings.gallery||!all.length||!visible();win.classList.toggle('touring',!hall.hidden);
        scene();
        syncZoom();
        if(hall.hidden){immerse(false);manager.close();closeEditor();focus='';return}
        if(!editor.hidden){draft=exhibition(all,automatic?null:draft);drawList()}
        if(ids.length<2)auto=false;
        hall.querySelector('.museum-tip').textContent=ids.length?'左右滑动 · 轻触中央画作入镜':'点「布展」选择人设';
        if(!ids.length){
            plate.bind(null);
            inscription.textContent=room().duo?'请在布展中选满两人':'';
            focus='';label.textContent='暂未布展';number.textContent='0 / 0';
            prev.disabled=next.disabled=play.disabled=true;schedule();return;
        }
        if(!ids.includes(focus)){
            const saved=room().duo?room().albumFocus:null;
            focus=ids.includes(saved)?saved:!Array.isArray(room().order)&&ids.includes(current())?current():ids[0];
        }
        paint();
    }
    return {refresh,stopMusic:manager.stop,recorded:album.recorded,mailChanged:album.changed};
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
