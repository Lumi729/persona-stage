const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const effects=[['stroke','描边','#49253a'],['glow','发光','#ffbedf'],['shadow','阴影','#281828']];
export function plateEffects(style){
    const [s,g,d]=effects.map(([key,,fallback])=>{
        const c=style[key+'Color'],level=clamp(Number(style[key])||0,0,100)/100;
        const hex=/^#[0-9a-f]{6}$/i.test(c)?c:fallback;
        const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16));
        return {level,hex,rgba:'rgba('+rgb.join(',')+','+level+')'};
    });
    const shadows=[];
    if(g.level)shadows.push('0 0 3px '+g.rgba,'0 0 '+(4+12*g.level)+'px '+g.rgba);
    if(d.level)shadows.push('1px 2px 3px '+d.rgba);
    return {webkitTextStroke:s.level?(3*s.level).toFixed(2)+'px '+s.hex:'',
        paintOrder:s.level?'stroke fill':'',textShadow:shadows.join(', ')};
}
let fontSerial=0;
export function plaqueState(room,members){
    const key=JSON.stringify([...members].sort());
    const old=room.plateLayouts?.[key];
    return {key,art:old?.art||"",letters:old?.letters||{},x:old?.x??0,y:old?.y??0,size:old?.size??100,angle:old?.angle??0};
}
export function dragPlate(start,from,to,width,height){
    const delta=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
    const mid=a=>a.length===1?a[0]:{x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2};
    const a=mid(from),b=mid(to);
    const ratio=from.length===2&&delta(...from)>1?delta(...to)/delta(...from):1;
    return {...start,x:start.x+(b.x-a.x)*100/width,y:start.y+(b.y-a.y)*100/height,
        size:clamp(Math.round(start.size*ratio),50,200)};
}
export function plateEditor({readAsset,storeAsset,deleteAsset,notify,hall,plaque,room,button,el,save,pause,resume}){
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
        details.open=false;points.clear();base=null;commit();panel.hidden=true;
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
    const details=el('details',null,'plate-design'),file=el('input'),part=el('select'),font=el('select');
    const color=el('input'),pixels=el('input'),value=el('output');
    const fields=['姓名','题记与关系','编号'];
    const fonts={'默认':'','宋体':'"Songti SC", SimSun, serif','黑体':'"PingFang SC", "Microsoft YaHei", sans-serif','楷体':'KaiTi, STKaiti, cursive','圆体':'"Yuanti SC", "YouYuan", system-ui','等宽':'monospace'};
    function options(node,items,title){
        node.setAttribute('aria-label',title);
        for(const item of items){const opt=el('option',item);opt.value=item;node.append(opt)}
        node.value=items[0];
    }
    options(part,fields,'调整文字');options(font,Object.keys(fonts),'名牌字体');
    color.type='color';color.setAttribute('aria-label','名牌字色');
    pixels.type='range';pixels.min=8;pixels.max=48;pixels.setAttribute('aria-label','名牌字号');
    const rows=effects.map(([key,title,fallback])=>{
        const row=el('div'),tint=el('input'),level=el('input'),out=el('output');
        tint.type='color';level.type='range';level.min=0;level.max=100;
        tint.setAttribute('aria-label',title+'颜色');level.setAttribute('aria-label',title+'强度');
        tint.oninput=()=>letter({[key+'Color']:tint.value});
        level.oninput=()=>letter({[key]:Number(level.value)});
        row.append(el('span',title),tint,level,out);
        return {row,sync(style){
            tint.value=style[key+'Color']||fallback;level.value=style[key]||0;out.textContent=level.value+'%';
        }};
    });
    const faces=new Map(),fontFile=el('input'),fontRow=el('div'),status=el('small');
    const custom=el('option','上传字体');custom.value='自定义';font.append(custom);
    const addFont=button('上传字体',()=>fontFile.click()),delFont=button('移除字体',()=>{
        const style=record.letters[part.value];
        letter({fontId:'',filename:'',font:style.font==='自定义'?'默认':style.font});
    });
    fontFile.type='file';fontFile.hidden=true;fontFile.accept='.ttf,.otf,.woff,.woff2';
    fontRow.append(addFont,delFont,fontFile,status);
    let generation=0;
    function release(key){
        const face=faces.get(key);
        if(face)document.fonts.delete(face);
        faces.delete(key);
    }
    async function decode(blob){
        const face=new FontFace('QLPlate'+(++fontSerial),await blob.arrayBuffer());
        return face.load();
    }
    function install(key,face){
        release(key);document.fonts.add(face);faces.set(key,face);
    }
    function loadFonts(){
        const token=++generation;
        for(const key of fields){
            release(key);
            const id=record?.letters[key]?.fontId;
            if(!id)continue;
            const valid=()=>generation===token&&record?.letters[key]?.fontId===id;
            readAsset(id).then(decode).then(face=>{
                if(valid()){install(key,face);paintText();render()}
            }).catch(()=>{if(valid())notify(key+'字体读取失败，已使用备用字体，请重新上传。')});
        }
    }
    fontFile.onchange=async()=>{
        const blob=fontFile.files?.[0],key=part.value,token=generation;
        fontFile.value='';
        if(!blob||!record||addFont.disabled)return;
        if(!/\.(ttf|otf|woff2?)$/i.test(blob.name)||blob.size>32*1024*1024)
            return notify('请选择 32 MB 以内的 TTF、OTF、WOFF 或 WOFF2 字体。');
        const valid=()=>token===generation&&key===part.value&&!panel.hidden;
        addFont.disabled=true;part.disabled=true;delFont.disabled=true;
        let id;
        try{
            const face=await decode(blob);
            if(!valid())return;
            id=await storeAsset(blob);
            if(!valid()){await deleteAsset(id);return}
            install(key,face);
            letter({font:'自定义',fontId:id,filename:blob.name});
        }catch{
            if(id&&record?.letters[key]?.fontId!==id)deleteAsset(id).catch(()=>{});
            notify('字体未保存，请检查字体格式、浏览器支持和本机空间。');
        }finally{addFont.disabled=false;part.disabled=false;delFont.disabled=false}
    };
    function paintText(){
        fields.forEach((key,i)=>{
            const node=plaque.children[i],style=record?.letters[key]||{};
            node.style.fontFamily=style.font==='自定义'?(faces.get(key)?.family||''):(fonts[style.font]||'');
            Object.assign(node.style,plateEffects(style));
            node.style.fontSize=style.px?style.px+'px':'';
            node.style.color=style.color||'';
            if(key===part.value){
                rows.forEach(item=>item.sync(style));
                custom.disabled=delFont.hidden=!style.fontId;
                status.textContent=style.filename||'TTF / OTF / WOFF / WOFF2';
                font.value=style.font||'默认';color.value=style.color||'#4b2c26';
                pixels.value=style.px||Math.round(parseFloat(document.defaultView?.getComputedStyle(node).fontSize)||(i?11:16));
                value.textContent=pixels.value+'px';
            }
        });
    }
    function letter(patch){
        if(!record)return;
        const key=part.value,old=record.letters[key]?.fontId;
        const reset=old?{fontId:old,filename:record.letters[key].filename}:{};
        record.letters={...record.letters,[key]:patch?{...record.letters[key],...patch}:reset};
        if(old&&old!==record.letters[key].fontId){
            if(!record.letters[key].fontId)release(key);
            deleteAsset(old).catch(()=>{});
        }
        dirty=true;paintText();render();commit();
    }
    part.onchange=paintText;font.onchange=()=>letter({font:font.value});
    color.oninput=()=>letter({color:color.value});pixels.oninput=()=>letter({px:Number(pixels.value)});
    let url='',revision=0;
    async function paintArt(){
        const token=++revision,id=record?.art;
        if(url)URL.revokeObjectURL(url);
        url='';plaque.classList.remove('has-art');plaque.style.backgroundImage='';
        remove.hidden=!id;
        if(!id)return;
        try{
            const blob=await readAsset(id);
            if(token!==revision||!blob)return;
            url=URL.createObjectURL(blob);plaque.classList.add('has-art');
            plaque.style.backgroundImage='url("'+url+'")';
        }catch{if(token===revision)notify('名牌底图读取失败，请重新上传。')}
    }
    function replaceArt(id){
        const old=record.art;record.art=id;dirty=true;commit();paintArt();
        if(old&&old!==id)deleteAsset(old).catch(()=>{});
    }
    file.type='file';file.accept='image/png,image/webp,image/jpeg';file.hidden=true;
    const upload=button('上传名牌',()=>file.click()),remove=button('移除底图',()=>replaceArt(''));
    file.onchange=async()=>{
        const image=file.files?.[0],token=revision;file.value='';
        if(!image||!record||upload.disabled)return;
        if(!file.accept.split(',').includes(image.type)||image.size>8*1024*1024)return notify('请选择 8 MB 以内的 PNG、WebP 或 JPG。');
        upload.disabled=true;
        try{
            const bitmap=await createImageBitmap(image);bitmap.close();
            const id=await storeAsset(image);
            if(token!==revision){await deleteAsset(id);return}
            replaceArt(id);
        }catch{notify('名牌未保存，请检查图片或本机空间。')}
        finally{upload.disabled=false}
    };
    const artRow=el('div'),textRow=el('div'),sizeRow=el('div');
    artRow.append(upload,remove,file,el('small','建议透明横图 · ≤8 MB'));
    textRow.append(part,font,color);sizeRow.append(el('span','字号'),pixels,value,button('还原文字',()=>letter(null)));
    details.append(el('summary','名牌美化 · 底图与文字'),artRow,textRow,sizeRow,fontRow,...rows.map(item=>item.row),el('small','每栏单独设置 · 强度为 0 关闭效果'));
    panel.append(details);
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
        entry.hidden=!record;paintArt();loadFonts();paintText();render();
    }
    return {entry,bind,close,finish,editing:()=>!panel.hidden};
}
