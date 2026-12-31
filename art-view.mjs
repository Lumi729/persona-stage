// All gallery actions resolve a specific picture, never an array position.
export const toolsForArt=[
    ['img2img','图生图','tool-image','base'],['inpaint','局部重绘','tool-image','base'],
    ['vibe','氛围参考','vibe'],['vibelib','存入氛围库','vibelib'],['reference','精确参考','ref'],
    ['reverse','看图反推 tags','reverse'],['meta','读原图信息','meta'],['director','导演工具 / 放大','tool-image']
];
export function artRecord(item,asset){
    return item.artHistory?.find(r=>r.asset===asset);
}
export function saveScene(item,asset,scene){
    if(!item.illustrations?.includes(asset))throw Error('图片已经移除。');
    let row=artRecord(item,asset);
    if(!row){
        row={asset,tag:'手动补录',draw:'原参数未知'};
        (item.artHistory??=[]).push(row);
    }
    if(!Object.hasOwn(row,'original'))row.original=structuredClone(row.scene||null);
    row.scene=structuredClone(scene);
    return row;
}
export function artParams(payload){
    const result={};
    for(const k of ['prompt','negative_prompt','seed','model','width','height','steps','scale','sampler','scheduler','cfg_rescale']){
        const val=payload[k];
        if(['string','number'].includes(typeof val))result[k]=val;
    }
    if(payload.direct?.model)result.model=payload.direct.model;
    return result;
}
export async function toMeow(blob,[kind,label,file,section=kind],doc=document){
    const panel=doc.getElementById('meow-dialog'),input=doc.getElementById('meow-'+file+'-file');
    const tab=panel?.querySelector('[data-page="tools"]'),area=doc.getElementById('meow-sec-'+section);
    const mode=doc.getElementById('meow-tool-mode');
    if(!input||input.disabled||!tab||!area||!mode)throw Error('请更新猫猫星绘并刷新酒馆。');
    if(!confirm('把这张图交给猫猫的「'+label+'」？会更新对应工具里的素材或基础图，不会自动生图。'))return;
    const dt=new DataTransfer();
    dt.items.add(new File([blob],'千梨镜.png',{type:blob.type||'image/png'}));
    input.files=dt.files;
    if(!panel.open)panel.showModal();
    tab.click();
    if(kind==='img2img'||kind==='inpaint'){
        mode.value=kind;mode.dispatchEvent(new Event('change',{bubbles:true}));
    }
    let observer;
    if(kind==='inpaint'){
        const preview=doc.getElementById('meow-tool-preview');
        if(preview){
            observer=new MutationObserver(()=>{
                if(!preview.querySelector('img')||input.files.length)return;
                observer.disconnect();
                if(panel.open&&mode.value==='inpaint')doc.getElementById('meow-tool-mask')?.click();
            });
            observer.observe(preview,{childList:true});
            setTimeout(()=>observer.disconnect(),10000);
        }
    }
    area.open=true;input.dispatchEvent(new Event('change',{bubbles:true}));
    area.scrollIntoView?.({block:'start'});
    return panel;
}
export async function currentPreview(ext){
    const scope=ext.meow_gallery_scope,id=ext.meow_preview?.draw;
    if(!scope||!id)throw Error('请先在猫猫的星绘页选好预览图。');
    const {galleryStore}=await import('../meow/storage.js');
    const entry=await galleryStore(scope).get(id);
    if(!entry||ext.meow_preview?.draw!==id||!/^data:image\/png;base64,iVBOR/.test(entry.src))throw Error('没有找到选中的 PNG 原图，请重新选择。');
    const blob=await (await fetch(entry.src)).blob();
    if(blob.size>8*1024*1024)throw Error('原图超过 8 MB。');
    const payload=artParams(entry.payload||{});
    const scene=entry.scene|| (payload.prompt?{title:entry.title,prompt:payload.prompt,negative_prompt:payload.negative_prompt||'',full_prompt:true}:null);
    return {blob,scene,payload};
}
export function mountPictures({standalone,onClose,getContext,collect,item,images,el,button,info,picture,coverButton,remove,redraw,save,valid,stop,readAsset,notify}){
    const viewer=el('dialog',null,'ql-art-view');
    images.after(viewer);
    let active,working=false;
    const ids=()=>item.illustrations||[];
    const check=id=>{if(!valid()||!ids().includes(id))throw Error('回忆或图片已变化，请重新打开。')};
    const report=e=>{
        const msg=e.message||'图片操作失败';
        if(viewer.open)viewer.querySelector('.ql-art-nav')?.after(info(msg));else notify(msg);
    };
    function move(n){
        if(!working&&ids().length)open(ids()[(ids().indexOf(active)+n+ids().length)%ids().length]);
    }
    viewer.onkeydown=e=>{if(e.key==='ArrowRight')move(1);if(e.key==='ArrowLeft')move(-1)};
    viewer.oncancel=e=>{if(working)e.preventDefault()};
    let url,seq=0;
    function release(){seq++;if(url)URL.revokeObjectURL(url);url=null}
    viewer.onclose=()=>{if(!viewer.open){release();viewer.replaceChildren();onClose?.()}};
    async function run(id,fromEditor=false){
        check(id);
        if(working)throw Error('正在绘图，请稍候。');
        const row=artRecord(item,id);
        if(!row?.scene?.prompt)return edit(id);
        working=true;
        const status=info('准备重绘…'),cancel=button('停止重绘',stop);
        const target=viewer.open?viewer:images;
        target.prepend(status,cancel);
        try{
            const ok=await redraw(row,msg=>status.textContent=msg);
            if(!ok){if(fromEditor)throw Error('已取消重绘');return}
            if(valid()){
                display();
                const next=ids().at(-1);
                if(fromEditor)setTimeout(()=>{if(valid())open(next)},0);
                else {working=false;await open(next)}
            }
        }finally{working=false;status.remove();cancel.remove()}
    }
    async function edit(id){
        try{
            if(working)return;
            const {mountTagEditor}=await import('../meow/tag-editor.js');
            check(id);
            const row=artRecord(item,id);
            const scene=structuredClone(row?.scene||{title:item.title,prompt:'',characters:[]});
            scene.negative_prompt??='';
            let modal;
            const editor=mountTagEditor({createElement:t=>document.createElement(t),body:{append(node){modal=node;node.id='';node.className='ql-art-editor';images.after(node)}}});
            modal.onclose=()=>modal.remove();
            editor.open({scene,onStop:stop,onSave:async result=>{
                check(id);const edited=saveScene(item,id,result);save(edited);
                if(!viewer.open)display();
                else viewer.querySelector('strong').textContent=result.title;
            },onRedraw:()=>run(id,true)});
            if(!row?.scene)modal.prepend(info('旧图没有保存 tags，可手填，或用「看图反推 tags」后粘贴。'));
        }catch(e){report(e)}
    }
    function actions(id,box){
        const del=button(standalone?'删除这张':'删除图片',()=>{
            if(working||!remove(id))return;
            display();
            if(viewer.open){if(ids().length)open(ids().at(-1));else viewer.close()}
        });
        box.append(button('修改 tags',()=>edit(id)),button('重绘（新种子）',()=>run(id).catch(report)));
        if(coverButton)box.append(coverButton(item,id,del));
        box.append(del);
    }
    async function open(id){
        if(working)return;
        release();const ticket=seq;active=id;
        const row=artRecord(item,id),p=row?.payload||{};
        const nav=el('div',null,'ql-art-nav');
        nav.append(button('‹ 上一张',()=>move(-1)),el('span',(ids().indexOf(id)+1)+' / '+ids().length),button('下一张 ›',()=>move(1)),button('关闭',()=>viewer.close()));
        const frame=el('div',null,'ql-art-photo'),img=el('img'),bar=el('div'),use=el('details'),params=el('details'),source=el('details');
        use.append(el('summary','用这张图 · 猫猫工具'));
        params.append(el('summary','原图参数与正负提示词'));
        const original=Object.hasOwn(row||{},'original')?row.original:row?.scene;
        params.append(el('pre',p.prompt?JSON.stringify(p,null,2):'旧图没有记录完整绘图参数。'));
        if(original)params.append(el('pre',JSON.stringify(original,null,2)));
        source.append(el('summary',standalone?'穿搭描述与引用原文':'查看回忆与引用原文'),el('pre',[row?.memory||item.text,row?.excerpt||item.excerpt].filter(Boolean).join('\n\n')));
        img.alt=item.title;frame.append(img);
        img.onclick=()=>frame.classList.toggle('zoom');
        let start;
        img.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null};
        img.ontouchend=e=>{
            if(!start||frame.classList.contains('zoom'))return;
            const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
            if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy))move(dx<0?1:-1);
            start=null;
        };
        viewer.replaceChildren(nav,frame,el('strong',row?.scene?.title||item.title),bar,use,info([row?.tag,row?.draw,p.model,p.seed!=null?'Seed '+p.seed:''].filter(Boolean).join(' · ')),params,source);
        actions(id,bar);
        if(!viewer.open)viewer.showModal();
        viewer.scrollTop=0;
        const blob=await readAsset(id).catch(()=>null);
        if(seq!==ticket||!viewer.open||!valid())return;
        if(!blob){frame.replaceChildren(info('本机找不到原图。'));return}
        img.src=url=URL.createObjectURL(blob);
        const ext=({'image/jpeg':'jpg','image/webp':'webp'})[blob.type]||'png';
        const link=el('a','下载 '+ext.toUpperCase());link.href=url;link.download='千梨镜-'+(p.seed??ids().indexOf(id)+1)+'.'+ext;bar.prepend(link);
        for(const tool of toolsForArt)use.append(button(tool[1],async()=>{
            try{
                const before=getContext().extensionSettings.meow_preview?.draw;
                const panel=await toMeow(blob,tool);
                panel?.addEventListener('close',()=>{
                    const after=getContext().extensionSettings.meow_preview?.draw;
                    if(valid()&&after&&after!==before)collect();
                },{once:true});
            }catch(e){report(e)}
        }));
        if(standalone)use.append(button('收回星绘预览到这套穿搭',collect));
        use.append(info('关闭猫猫时若星绘预览有变化，会询问是否收回本段回忆。局部重绘也可在基础图下点「画蒙版」。'));
        use.append(button('另存到猫猫图库',async()=>{
            try{
                check(id);
                const scope=getContext().extensionSettings.meow_gallery_scope;
                if(!scope||!p.prompt)throw Error('缺少猫猫图库或原图参数，请先下载原图。');
                if(!confirm('复制此图和绘图参数到猫猫本机图库？不会附上聊天或回忆正文。'))return;
                const {galleryStore}=await import('../meow/storage.js');
                const src=await new Promise((resolve,reject)=>{
                    const file=new FileReader();file.onload=()=>resolve(file.result);file.onerror=()=>reject(Error('读取原图失败'));file.readAsDataURL(blob);
                });
                check(id);
                await galleryStore(scope).putIfAbsent({id:crypto.randomUUID(),created:Date.now(),src,title:row.scene?.title||'千梨镜',source:[],bad:false,payload:structuredClone(p),scene:structuredClone(row.scene)});
                use.append(info('已复制，刷新酒馆后可在猫猫图库查看。'));
            }catch(e){use.append(info(e.message))}
        }));
    }
    function display(){
        if(standalone)return;
        images.replaceChildren();
        for(const id of ids()){
            const mat=el('div',null,'book-print'),thumb=button('',()=>open(id));
            thumb.className='ql-art-thumb';thumb.setAttribute('aria-label','打开插画大图');
            picture(id,thumb);mat.append(thumb);actions(id,mat);images.append(mat);
        }
    }
    display();
    display.open=open;
    display.close=()=>{release();viewer.close();viewer.remove()};
    return display;
}
