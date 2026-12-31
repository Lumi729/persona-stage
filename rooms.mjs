export function roomsFor(settings){
    if(!settings.halls?.length)settings.halls=[{key:'main',title:'卢浮宫',order:settings.galleryOrder,art:[]}];
    return settings.halls;
}
export function worksFor(all,room){
    const alive=new Set(all),order=Array.isArray(room.order)?[...new Set(room.order)]:[...alive];
    if(!room.duo)return order.filter(x=>alive.has(x)).map(x=>[x]);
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
        if(duo&&!Array.isArray(room.order))room.order=entries().map(x=>x.id);
        assign('duo',duo);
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
        const image=el('img');image.src='/User%20Avatars/'+encodeURIComponent(person.value);image.alt=name(person.value);
        preview.append(image);
        if(cfg.frame){
            const blob=await readAsset(cfg.frame).catch(()=>null);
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
            const key=(u.key==='frame'?art(person.value):room)[u.key];
            u.remove.disabled=!key;u.label.textContent=u.title+(key?' · 已设置':'');
        }
    }
    function upload(key,caption){
        const input=el('input'),label=el('span'),remove=button('移除',()=>change(''));
        const music=key==='music',frame=key==='frame';
        input.type='file';input.accept=music?'audio/*':frame?'image/png,image/webp':'image/png,image/webp,image/jpeg';
        uploads.push({key,label,remove,title:caption});
        function change(value){
            const old=(frame?art(person.value):room)[key];
            if(frame){updateArt({frame:value});sample()}else assign(key,value);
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
    controls.append(row(picker,add),field('展厅名',title),row(kind,skin),
        el('small','新厅先点完成，再到布展选人。双人按顺序两两成对，落单者不展出。'),
        upload('back','展厅背景'),upload('decor','前景装饰 · 透明 PNG / WebP'),upload('music','循环音乐'),
        el('h4','私人画框与铭牌'),field('选择人设',person),row(preview,style,tint),
        upload('frame','专属画框 · 中间透明的 3:4 PNG / WebP'),field('铭牌题记',text),
        el('small','上传的画框优先显示，移除后恢复内置样式。修改自动保存，素材仅保存在当前浏览器。'));
    function fill(){
        options(picker,rooms.map(r=>[r.key,r.title]));picker.value=room.key;
        title.value=room.title;kind.value=room.duo?'pair':'solo';skin.value=room.skin||'classic';
        options(person,entries().map(x=>[x.id,name(x.id)]));loadPerson();controls.scrollTop=0;
    }
    function open(id){
        onPause();panel.hidden=false;fill();
        if(id){person.value=id;loadPerson()}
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
        if(!room.music)return notify('先在展厅里上传音乐。');
        const version=++musicVersion;
        try{
            const blob=await readAsset(room.music);if(version!==musicVersion)return;
            if(!blob)throw Error();
            pauseTheme();player.src=musicUrl=URL.createObjectURL(blob);await player.play();
            if(version===musicVersion)sound.textContent='Ⅱ';
        }catch{if(version===musicVersion){stop();notify('音乐无法播放，请重新上传或点音乐按钮。')}}
    }
    return {open,sound,stop,art,decorate,room:()=>room,isOpen:()=>!panel.hidden,
        close(){panel.hidden=true;releaseSample();stop()},
        play(){if(room.music&&!musicUrl)toggleSound()}};
}
