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
export function shiftText(start,dx,dy,angle,size){
    const a=angle*Math.PI/180,k=100/size;
    return {tx:clamp(Math.round((start.tx||0)+k*(dx*Math.cos(a)+dy*Math.sin(a))),-300,300),
        ty:clamp(Math.round((start.ty||0)+k*(dy*Math.cos(a)-dx*Math.sin(a))),-300,300)};
}
export async function downloadFont(link,signal){
    let url;
    try{url=new URL(link)}catch{}
    if(url?.protocol!=='https:'||url.username||url.password)throw Error('请填写 HTTPS 字体文件直链。');
    const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok||!response.body)throw Error('无法下载字体，请检查直链权限。');
    const reader=response.body.getReader(),chunks=[];
    let total=0;
    for(;;){
        const {done,value}=await reader.read();
        if(done)break;
        total+=value.byteLength;
        if(total>32*1024*1024){await reader.cancel();throw Error('字体超过 32 MB。')}
        chunks.push(value);
    }
    return new Blob(chunks);
}
export function plaqueState(room,members){
    const key=JSON.stringify([...members].sort());
    const old=room.plateLayouts?.[key];
    return {key,lines:old?.lines||[],sequence:old?.sequence||0,hiddenFields:old?.hiddenFields||{},art:old?.art||"",letters:old?.letters||{},x:old?.x??0,y:old?.y??0,size:old?.size??100,angle:old?.angle??0};
}
export function dragPlate(start,from,to,width,height){
    const delta=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
    const mid=a=>a.length===1?a[0]:{x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2};
    const a=mid(from),b=mid(to);
    const ratio=from.length===2&&delta(...from)>1?delta(...to)/delta(...from):1;
    return {...start,x:start.x+(b.x-a.x)*100/width,y:start.y+(b.y-a.y)*100/height,
        size:clamp(Math.round(start.size*ratio),50,200)};
}
export function plateEditor({settings,readAsset,storeAsset,deleteAsset,notify,hall,plaque,room,button,el,save,pause,resume}){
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
        removeLine.textContent='删除此行';request?.abort();request=null;link.value='';textDrag=null;details.open=false;points.clear();base=null;commit();panel.hidden=true;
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
    const placement=[['tx','左右',300],['ty','上下',300],['tilt','旋转',180]].map(([key,title,max])=>{
        const row=el('div'),slider=el('input'),out=el('output');
        slider.type='range';slider.min=-max;slider.max=max;slider.step=1;
        slider.setAttribute('aria-label','文字'+title);
        slider.oninput=()=>letter({[key]:Number(slider.value)});
        const step=n=>letter({[key]:clamp(Number(slider.value)+n,-max,max)});
        row.append(el('span',title),button('−',()=>step(-1)),slider,button('＋',()=>step(1)),out);
        return {row,sync(style){slider.value=style[key]||0;out.textContent=slider.value+(key==='tilt'?'°':'px')}};
    });
    const tools=el('div'),linkRow=el('div'),link=el('input');
    tools.append(el('small','展开时可直接拖动文字'),button('文字归位',()=>letter({tx:0,ty:0,tilt:0})));
    link.type='url';link.placeholder='HTTPS 字体文件直链';link.setAttribute('aria-label','字体链接');
    const applyLink=button('导入链接',()=>importFont(null,link.value.trim()));
    linkRow.append(link,applyLink);
    let request,textDrag;
    fontFile.onchange=()=>{
        const blob=fontFile.files?.[0];fontFile.value='';
        if(blob)return importFont(blob);
    };
    async function importFont(blob,source){
        const key=part.value,token=generation;
        if(!record||addFont.disabled)return;
        if(blob&&(!/\.(ttf|otf|woff2?)$/i.test(blob.name)||blob.size>32*1024*1024))
            return notify('请选择 32 MB 以内的 TTF、OTF、WOFF 或 WOFF2 字体。');
        const controller=request=new AbortController();
        const timer=setTimeout(()=>controller.abort(),45000);
        const valid=()=>token===generation&&key===part.value&&!panel.hidden&&request===controller;
        add.disabled=removeLine.disabled=link.disabled=applyLink.disabled=addFont.disabled=part.disabled=delFont.disabled=true;
        applyLink.textContent='导入中…';
        let id;
        try{
            if(!blob)blob=await downloadFont(source,controller.signal);
            const face=await decode(blob);
            if(!valid())return;
            id=await storeAsset(blob);
            if(!valid()){await deleteAsset(id);return}
            install(key,face);
            letter({font:'自定义',fontId:id,filename:blob.name||'链接字体 · 已存本机'});
            link.value='';
        }catch(error){
            if(id&&record?.letters[key]?.fontId!==id)deleteAsset(id).catch(()=>{});
            if(valid())notify(source!==undefined?(error.name==='Error'?error.message:'导入失败，请用允许跨域的字体文件直链，或下载后上传。'):'字体未保存，请检查字体格式、浏览器支持和本机空间。');
        }finally{
            clearTimeout(timer);
            if(request===controller)request=null;
            applyLink.textContent='导入链接';
            add.disabled=removeLine.disabled=link.disabled=applyLink.disabled=addFont.disabled=part.disabled=delFont.disabled=false;
        }
    }
    const lineRow=el('div'),editor=el('input'),add=button('新增文字',addLine);
    const removeLine=button('删除此行',deleteLine),toggle=button('隐藏此行',()=>{
        const key=part.value;
        record.hiddenFields={...record.hiddenFields,[key]:!record.hiddenFields[key]};
        dirty=true;paintText();commit();
    });
    editor.type='text';editor.placeholder='输入这一行的文字';editor.setAttribute('aria-label','自定义文字');
    lineRow.append(add,editor,removeLine,toggle);
    function lineTitle(line){return '✎ '+(line.text.trim()||'空白行')}
    function syncLines(selected){
        while(plaque.children.length>3)plaque.lastElementChild.remove();
        while(part.children.length>3)part.lastElementChild.remove();
        fields.length=3;
        for(const line of record?.lines||[]){
            fields.push(line.id);
            const opt=el('option',lineTitle(line));opt.value=line.id;part.append(opt);
            plaque.append(el('span',line.text,'plate-line'));
        }
        part.value=fields.includes(selected)?selected:fields[0];
        link.value='';removeLine.textContent='删除此行';
    }
    function addLine(){
        if(!record||part.disabled)return;
        const id='line-'+(++record.sequence);
        const line={id,text:'新文字'};
        const occupied=new Set(record.lines.map(item=>record.letters[item.id]?.ty||0));
        let ty=-48;
        while(occupied.has(ty)&&ty>-288)ty-=24;
        if(occupied.has(ty))ty=Array.from({length:601},(_,i)=>i-300).find(y=>!occupied.has(y))??0;
        record.lines=[...record.lines,line];
        syncLines(id);letter({ty,px:16});
        editor.focus();editor.select();
    }
    editor.oninput=()=>{
        const key=part.value,i=fields.indexOf(key);
        if(i<3)return;
        const line={id:key,text:editor.value};
        record.lines=record.lines.map(item=>item.id===key?line:item);
        plaque.children[i].textContent=line.text;part.children[i].textContent=lineTitle(line);
        removeLine.textContent='删除此行';dirty=true;commit();
    };
    function deleteLine(){
        const key=part.value,i=fields.indexOf(key);
        if(i<3||part.disabled)return;
        if(removeLine.textContent!=='确认删除'){removeLine.textContent='确认删除';return}
        const asset=record.letters[key]?.fontId;
        record.lines=record.lines.filter(item=>item.id!==key);
        record.letters={...record.letters};delete record.letters[key];release(key);
        syncLines(fields[i+1]||fields[i-1]);dirty=true;paintText();commit();
        if(asset)deleteAsset(asset).catch(()=>{});
    }
    function paintText(){
        fields.forEach((key,i)=>{
            const node=plaque.children[i],style=record?.letters[key]||{};
            node.style.transform=style.tx||style.ty||style.tilt?'translate('+(style.tx||0)+'px,'+(style.ty||0)+'px) rotate('+(style.tilt||0)+'deg)':'';
            node.style.position=i>=3?'absolute':style.tx||style.ty||style.tilt?'relative':'';
            node.style.visibility=record?.hiddenFields[key]?'hidden':'';
            node.classList.toggle('line-active',i>=3&&key===part.value);
            node.style.fontFamily=style.font==='自定义'?(faces.get(key)?.family||''):(fonts[style.font]||'');
            Object.assign(node.style,plateEffects(style));
            node.style.fontSize=style.px?style.px+'px':'';
            node.style.color=style.color||'';
            if(key===part.value){
                editor.hidden=removeLine.hidden=i<3;toggle.hidden=i>=3;
                toggle.textContent=record?.hiddenFields[key]?'显示此行':'隐藏此行';
                if(i>=3&&editor.value!==record.lines[i-3].text)editor.value=record.lines[i-3].text;
                [...rows,...placement].forEach(item=>item.sync(style));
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
    part.onchange=()=>{removeLine.textContent='删除此行';link.value='';paintText()};font.onchange=()=>letter({font:font.value});
    color.oninput=()=>letter({color:color.value});pixels.oninput=()=>letter({px:Number(pixels.value)});
    let url='',revision=0,shown='';
    async function paintArt(){
        const token=++revision,id=record?.art||(record&&settings?.wholeTheme?.plate)||(record&&owner.themePack?.plate);
        remove.hidden=!record?.art;
        if(url&&shown===id)return;
        function apply(next){
            if(url)URL.revokeObjectURL(url);
            url=next;shown=id;
            plaque.classList.toggle('has-art',!!url);
            plaque.style.backgroundImage=url?'url("'+url+'")':'';
        }
        if(!id){apply('');return}
        let next;
        try{
            const blob=await readAsset(id);
            if(token!==revision)return;
            if(!blob){apply('');return}
            next=URL.createObjectURL(blob);
            const preload=el('img');preload.src=next;
            if(preload.decode)await preload.decode();
            if(token!==revision){URL.revokeObjectURL(next);return}
            apply(next);
        }catch{
            if(next)URL.revokeObjectURL(next);
            if(token===revision){apply('');notify('名牌底图读取失败，请重新上传。')}
        }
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
    details.append(el('summary','名牌美化 · 底图与文字'),artRow,textRow,lineRow,tools,...placement.map(item=>item.row),sizeRow,fontRow,linkRow,...rows.map(item=>item.row),el('small','每栏单独设置 · 强度为 0 关闭效果'));
    panel.append(details);
    const xy=e=>({x:e.clientX,y:e.clientY});
    function rebase(){base={record:{...record},points:[...points.values()]}}
    hall.addEventListener('pointerdown',e=>{
        if(textDrag||panel.hidden||panel.contains(e.target)||e.button!==0||points.size>=2)return;
        e.stopPropagation();e.preventDefault();
        hall.setPointerCapture(e.pointerId);
        const i=[...plaque.children].indexOf(e.target);
        if(details.open&&i>=0&&!points.size&&!part.disabled){
            const key=fields[i];
            if(part.value!==key){part.value=key;part.onchange()}
            textDrag={id:e.pointerId,key,start:record.letters[key]||{},...xy(e)};
            return;
        }
        points.set(e.pointerId,xy(e));rebase();
    },true);
    hall.addEventListener('pointermove',e=>{
        if(textDrag?.id===e.pointerId){
            e.stopPropagation();
            const {start,key,x,y}=textDrag;
            if(!fields.includes(key))return;
            record.letters={...record.letters,[key]:{...start,...shiftText(start,e.clientX-x,e.clientY-y,record.angle,record.size)}};
            dirty=true;paintText();return;
        }
        if(!points.has(e.pointerId))return;
        e.stopPropagation();points.set(e.pointerId,xy(e));
        record=dragPlate(base.record,base.points,[...points.values()],hall.clientWidth||1,hall.clientHeight||1);
        dirty=true;render();
    },true);
    function up(e){
        if(textDrag?.id===e.pointerId){e.stopPropagation();textDrag=null;commit();return}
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
        for(const key of faces.keys())release(key);
        syncLines(part.value);entry.hidden=!record;paintArt();loadFonts();paintText();render();
    }
    return {entry,bind,close,finish,editing:()=>!panel.hidden};
}
