import {importPack} from './theme-pack.mjs?v=0428';
export const isChar=id=>typeof id==='string'&&id.startsWith('char/');
export const pairKey=members=>JSON.stringify([...members].sort());
export const portraitUrl=id=>isChar(id)?'/characters/'+encodeURIComponent(id.slice(5)):'/User%20Avatars/'+encodeURIComponent(id);
export function characterList(cards){
    const map=new Map();
    for(const ch of cards||[]){
        if(!ch?.avatar||ch.avatar==='none')continue;
        const id='char/'+ch.avatar;
        map.set(id,{id,name:ch.name||ch.avatar});
    }
    return map;
}
export function roomsFor(settings){
    if(!settings.halls?.length)settings.halls=[{key:'main',title:'卢浮宫',order:settings.galleryOrder,art:[]}];
    return settings.halls;
}
export function worksFor(all,room){
    const alive=new Set(all),order=Array.isArray(room.order)?[...new Set(room.order)]:[...alive];
    if(!room.duo)return order.filter(x=>!isChar(x)&&alive.has(x)).map(x=>[x]);
    const pairs=[];
    for(let i=0;i+1<order.length;i+=2){
        if(alive.has(order[i])&&alive.has(order[i+1]))pairs.push(order.slice(i,i+2));
    }
    return pairs;
}
export function createRooms({settings,save,el,button,entries,name,hall,win,refresh,notify,readAsset,storeAsset,deleteAsset,pauseTheme,onPause}){
    const rooms=roomsFor(settings);
    let room=rooms.find(x=>x.key===settings.hallKey)||rooms[0],busy=false;
    const panel=el('section',null,'room-manager'),picker=el('select'),title=el('input'),kind=el('select'),skin=el('select');
    const person=el('select'),style=el('select'),tint=el('input'),text=el('input'),preview=el('div',null,'sample-frame');
    panel.hidden=true;hall.append(panel);
    function options(input,values){
        input.replaceChildren();
        for(const [v,n] of values){const o=el('option',n);o.value=v;input.append(o)}
    }
    function field(label,input){const f=el('label',label);f.append(input);return f}
    function row(...children){const r=el('div',null,'room-line');r.append(...children);return r}
    const art=(id)=>room.art?.find(x=>x.id===id)||{id};
    function updateArt(patch){
        room.art??=[];
        const id=person.value;
        if(!id)return;
        room.art=room.art.filter(x=>x.id!==id).concat({...art(id),...patch});
        save();
    }
    function assign(key,value){room[key]=value;save()}
    const controls=el('div',null,'room-scroll');
    const close=button('完成',()=>{if(!busy){panel.hidden=true;releaseSample();refresh()}});
    panel.append(row(el('strong','展厅与装裱'),close),controls);
    title.maxLength=24;text.maxLength=60;text.placeholder='生日、印象词或一句题记';tint.type='color';
    options(kind,[['solo','单人展厅'],['pair','双人展厅']]);
    options(skin,[['classic','玫瑰丝绒'],['night','午夜蓝金'],['pearl','月白鎏银'],['forest','孔雀绿']]);
    options(style,[['classic','古典金框'],['silver','银雕椭圆'],['wood','胡桃木'],['paint','自选颜色'],['bare','无框']]);
    const add=button('新建',()=>{
        const next={key:crypto.randomUUID(),title:'新展厅 '+(rooms.length+1),order:[],art:[]};
        rooms.push(next);switchRoom(next);
    });
    function switchRoom(next){
        room=next;settings.hallKey=next.key;save();stop();fill();
    }
    picker.onchange=()=>switchRoom(rooms.find(x=>x.key===picker.value));
    title.onchange=()=>{assign('title',title.value.trim()||room.title);title.value=room.title;picker.selectedOptions[0].textContent=room.title};
    kind.onchange=()=>{
        const duo=kind.value==='pair';
        if(duo&&!Array.isArray(room.order))room.order=[];
        assign('duo',duo);fillMembers();
    };
    skin.onchange=()=>assign('skin',skin.value);
    person.onchange=loadPerson;
    style.onchange=()=>{updateArt({style:style.value});sample()};
    tint.oninput=()=>{style.value='paint';updateArt({tint:tint.value,style:'paint'});sample()};
    text.oninput=()=>updateArt({text:text.value});
    let sampleUrl='',sampleVersion=0;
    function releaseSample(){
        sampleVersion++;if(sampleUrl)URL.revokeObjectURL(sampleUrl);sampleUrl='';
        preview.replaceChildren();
    }
    async function sample(){
        releaseSample();const revision=sampleVersion;
        const cfg=art(person.value);
        decorate(preview,cfg);
        const image=el('img');image.src=portraitUrl(person.value);image.alt=name(person.value);
        preview.append(image);
        if(cfg.frame||room.themePack?.frame){
            const blob=await readAsset(cfg.frame||room.themePack.frame).catch(()=>null);
            if(!blob||revision!==sampleVersion)return;
            const overlay=el('img',null,'frame-art');overlay.alt='';overlay.src=sampleUrl=URL.createObjectURL(blob);
            preview.append(overlay);preview.classList.add('custom-frame');
        }
    }
    function loadPerson(){
        const cfg=art(person.value);
        style.value=cfg.style||'classic';tint.value=cfg.tint||'#ba8452';text.value=cfg.text||'';
        sample();syncAssets();
    }
    const uploads=[];
    function syncAssets(){
        for(const u of uploads){
            const key=(u.paired?selectedPair():u.key==='frame'?art(person.value):room)[u.key];
            u.remove.disabled=!key;u.label.textContent=u.title+(key?' · 已设置':'');
        }
    }
    function upload(key,caption){
        const input=el('input'),label=el('span'),remove=button('移除',()=>change(''));
        const music=key==='music',frame=key==='frame'||key==='jointFrame',paired=key==='photo'||key==='jointFrame';
        input.type='file';input.accept=music?'audio/*':frame?'image/png,image/webp':'image/png,image/webp,image/jpeg';
        uploads.push({key,label,remove,title:caption,paired});
        function change(value){
            const old=(paired?selectedPair():frame?art(person.value):room)[key];
            if(paired){
                patchPair({[key]:value,...(key==='photo'?{joint:!!value,sourceIllustration:''}:{})});loadPair();
            }else if(frame){updateArt({frame:value});sample()}else assign(key,value);
            if(music)stop();
            syncAssets();if(old)deleteAsset(old).catch(()=>{});
        }
        input.onchange=async()=>{
            const file=input.files?.[0];input.value='';if(!file||busy)return;
            if(!(music?file.type.startsWith('audio/'):input.accept.split(',').includes(file.type))||file.size>(music?20:8)*1024*1024)
                return notify(music?'请选择 20 MB 以内的音频。':'请检查图片格式和大小，限 8 MB。');
            busy=true;controls.inert=true;close.disabled=true;
            try{
                if(!music){const bitmap=await createImageBitmap(file);bitmap.close()}
                const id=await storeAsset(file);change(id);
            }catch{notify('素材未保存，请检查格式或浏览器空间。')}
            finally{busy=false;controls.inert=false;close.disabled=false}
        };
        const part=el('div',null,'room-upload');part.append(row(label,remove),input);return part;
    }
    const pairs=el('section',null,'pair-settings'),pairSelect=el('select'),layout=el('select');
    const relation=el('input'),anniversary=el('input'),line=el('textarea'),pairBody=el('div'),hint=el('small');
    relation.maxLength=32;anniversary.maxLength=28;line.maxLength=100;
    relation.placeholder='例如 · 青梅竹马';anniversary.placeholder='例如 · 初遇于 5 月 20 日';line.placeholder='写给彼此的一句话';line.rows=2;
    options(layout,[['split','左右双框'],['joint','合照单框']]);
    const selectedPair=()=>room.pairs?.[pairSelect.value]||{};
    function patchPair(change){
        if(!pairSelect.value)return;
        room.pairs??={};
        room.pairs[pairSelect.value]={...selectedPair(),...change};
        if(change.joint&&room.looks?.some(l=>pairKey(l.members)===pairSelect.value)){
            const look=room.looks.find(l=>pairKey(l.members)===pairSelect.value);
            look.joint=true;
        }
        save();
    }
    function loadPair(){
        const cfg=selectedPair();
        layout.value=cfg.joint?'joint':'split';
        relation.value=cfg.relation||'';anniversary.value=cfg.anniversary||'';line.value=cfg.line||'';
        syncAssets();
    }
    function fillMembers(focus){
        const people=entries(),list=worksFor(people.map(x=>x.id),room);
        options(person,people.map(x=>[x.id,(isChar(x.id)?'Char · ':'User · ')+name(x.id)]));
        if(focus&&people.some(x=>x.id===focus))person.value=focus;
        pairs.hidden=!room.duo;
        if(room.duo)lookOptions();
        const choices=room.duo?[...new Map([...list,...(room.looks||[]).map(l=>l.members)].map(m=>[pairKey(m),m])).values()]:[];
        options(pairSelect,choices.map(m=>[pairKey(m),m.map(name).join(' × ')]));
        const active=room.looks?.find(l=>'look:'+l.id===focus)?.members||choices.find(m=>m.includes(focus));
        if(active)pairSelect.value=pairKey(active);
        pairBody.hidden=!choices.length;
        hint.textContent=choices.length?'上传合照后自动切到单框。切回双框会保留合照。':'先点完成，在布展里勾选 User 或 Char，两两排好后保存。';
        loadPair();loadPerson();
    }
    pairSelect.onchange=loadPair;
    layout.onchange=()=>{
        if(layout.value==='joint'&&!selectedPair().photo){layout.value='split';return notify('请先上传这对的合照。')}
        patchPair({joint:layout.value==='joint'});
    };
    relation.oninput=()=>patchPair({relation:relation.value});
    anniversary.oninput=()=>patchPair({anniversary:anniversary.value});
    line.oninput=()=>patchPair({line:line.value});
    pairBody.append(field('选择一对',pairSelect),field('展示方式',layout),
        upload('photo','上传双人合照'),upload('jointFrame','合照画框 · 透明 PNG / WebP'),
        field('关系名牌',relation),field('纪念日',anniversary),field('专属情话',line));
    const left=el('select'),right=el('select'),dress=el('select'),costume=el('input'),lookList=el('div');
    costume.type='file';costume.accept='image/png,image/webp,image/jpeg';
    function styles(){
        options(dress,[['','当前穿搭'],...(settings.wardrobes?.[left.value]?.outfits||[]).map(x=>[x.id,x.name])]);
    }
    left.onchange=styles;
    function lookOptions(){
        const people=entries();
        options(left,people.filter(p=>!isChar(p.id)).map(p=>[p.id,name(p.id)]));
        options(right,[...people.filter(p=>isChar(p.id)),...people.filter(p=>!isChar(p.id))].map(p=>[p.id,(isChar(p.id)?'Char · ':'User · ')+name(p.id)]));
        styles();lookList.replaceChildren();
        for(const l of room.looks||[])lookList.append(row(el('span',l.members.map(name).join(' × ')+' · '+l.title),button('撤下',()=>{
            room.looks=room.looks.filter(v=>v!==l);if(l.image)deleteAsset(l.image).catch(()=>{});save();fillMembers();
        })));
    }
    const addLook=button('加入这组搭配',async()=>{
        if(busy||!left.value||!right.value||left.value===right.value)return notify('请选择两位不同的人物。');
        const file=costume.files?.[0];
        if(file&&(!costume.accept.split(',').includes(file.type)||file.size>8388608))return notify('请选择 8 MB 以内的图片');
        const item={id:crypto.randomUUID(),members:[left.value,right.value],outfit:dress.value,title:dress.selectedOptions[0]?.textContent||'当前穿搭'};
        busy=true;controls.inert=true;close.disabled=true;
        try{
            if(file){(await createImageBitmap(file)).close();item.image=await storeAsset(file)}
            (room.looks??=[]).push(item);save();costume.value='';fillMembers(item.members[0]);
            left.value=item.members[0];right.value=item.members[1];styles();pairSelect.value=pairKey(item.members);loadPair();
        }catch{notify('搭配未保存，请检查图片和存储空间。')}
        finally{busy=false;controls.inert=false;close.disabled=false}
    });
    pairs.append(el('h4','自由配对 · 可重复加入同一对'),field('左侧 User',left),field('右侧 Char / User',right),field('左侧衣橱',dress),field('右侧穿搭图 · 可选',costume),addLook,lookList);
    pairs.append(el('h4','双人画作与名牌'),hint,pairBody);
    const packFile=el('input'),packState=el('small');
    packFile.type='file';packFile.accept='.json,application/json';packFile.style.display='none';
    const unapply=button('移除整套',()=>installPack(null));
    function showPack(){
        unapply.hidden=!room.themePack;
        packState.textContent=room.themePack?'已应用到本厅 · 单独上传的素材优先':'单人和双人厅通用 · 选择千梨镜美化包 JSON';
    }
    function installPack(pack){
        const old=room.themePack;
        stop();room.themePack=pack;save();showPack();sample();
        for(const id of Object.values(old||{}))deleteAsset(id).catch(()=>{});
    }
    packFile.onchange=async()=>{
        const file=packFile.files?.[0];packFile.value='';
        if(!file||busy)return;
        busy=true;controls.inert=true;close.disabled=true;packState.textContent='正在导入…';
        try{
            const pack=await importPack(file,storeAsset,deleteAsset);
            installPack(pack);notify('美化包已装好，点完成查看。');
        }catch{showPack();notify('导入失败，请检查美化包和本机空间。')}
        finally{busy=false;controls.inert=false;close.disabled=false}
    };
    const packRow=row(button('导入整套美化',()=>packFile.click()),unapply,packFile);
    controls.append(row(picker,add),field('展厅名',title),row(kind,skin),packRow,packState,
        el('small','新厅先点完成，再到布展选人。双人按顺序两两成对，落单者不展出。'),pairs,
        upload('back','展厅背景'),upload('decor','前景装饰 · 透明 PNG / WebP'),upload('music','循环音乐'),
        el('h4','私人画框与铭牌'),field('选择人设',person),row(preview,style,tint),
        upload('frame','专属画框 · 中间透明的 3:4 PNG / WebP'),field('铭牌题记',text),
        el('small','上传的画框优先显示，移除后恢复内置样式。修改自动保存，素材仅保存在当前浏览器。'));
    function fill(focus){showPack();
        options(picker,rooms.map(r=>[r.key,r.title]));picker.value=room.key;
        title.value=room.title;kind.value=room.duo?'pair':'solo';skin.value=room.skin||'classic';
        fillMembers(focus);controls.scrollTop=0;
    }
    function open(id){
        onPause();panel.hidden=false;fill(id);
    }
    function decorate(node,cfg){
        node.classList.remove('custom-frame');node.dataset.trim=cfg.style||'classic';
        node.style.setProperty('--trim',cfg.tint||'#ba8452');
    }
    let musicUrl='',musicVersion=0;
    const player=el('audio'),sound=button('♫',toggleSound);
    player.loop=true;sound.title='展厅音乐';
    function stop(){
        musicVersion++;player.pause();player.removeAttribute('src');player.load();
        if(musicUrl)URL.revokeObjectURL(musicUrl);musicUrl='';sound.textContent='♫';
    }
    async function toggleSound(){
        if(musicUrl){stop();return}
        if(!settings.wholeTheme?.music&&!room.music&&!room.themePack?.music)return notify('先在展厅里上传音乐。');
        const version=++musicVersion;
        try{
            const blob=await readAsset(room.music||settings.wholeTheme?.music||room.themePack?.music);if(version!==musicVersion)return;
            if(!blob)throw Error();
            pauseTheme();player.src=musicUrl=URL.createObjectURL(blob);await player.play();
            if(version===musicVersion)sound.textContent='Ⅱ';
        }catch{if(version===musicVersion){stop();notify('音乐无法播放，请重新上传或点音乐按钮。')}}
    }
    return {switchRoom,open,sound,stop,art,decorate,room:()=>room,isOpen:()=>!panel.hidden,
        close(){panel.hidden=true;releaseSample();stop()},
        play(){if((settings.wholeTheme?.music||room.music||room.themePack?.music)&&!musicUrl)toggleSound()}};
}

