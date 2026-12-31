import {closetArt} from './closet-art.mjs?v=0433';
import {openFitting} from './fitting.mjs?v=0433';
import { cleanWardrobe, cleanOutfit, addVersion, selectVersion } from './core.mjs?v=0433';

export function createWardrobe({getContext,activeUser,displayName,profile,dataFor,settings,save,current,showPanel,body,el,button,notify,render,readAsset,storeAsset,deleteAsset}) {
    settings.wardrobes ??= {};
    let previews=[],closeFitting,viewer;
    function view(id,image){
        if(current()!==id||viewer?.busy())return;
        viewer?.close();
        viewer=closetArt({id,image,current,get,put,body,el,button,readAsset,storeAsset,deleteAsset,getContext,notify,show,render});
    }
    const cleanup=()=>{viewer?.close();viewer=null;closeFitting?.();closeFitting=null;previews.forEach(URL.revokeObjectURL);previews=[]};
    const get=id=>cleanWardrobe(Object.hasOwn(settings.wardrobes,id)?settings.wardrobes[id]:{});
    const put=(id,w)=>{Object.defineProperty(settings.wardrobes,id,{value:cleanWardrobe(w),writable:true,enumerable:true,configurable:true});save()};
    const active=id=>{const w=get(id);return w.outfits.find(o=>o.id===w.active)};
    function updatePose(id,pose,outfitId=get(id).active){const w=get(id);const o=w.outfits.find(o=>o.id===outfitId);if(o){Object.assign(o,pose);put(id,w)}}
    async function copy(text){if(!text){notify('这组 tags 还是空的。');return}try{await navigator.clipboard.writeText(text);notify('Tags 已复制。')}catch{const area=el('textarea');area.value=text;body.append(area);area.focus();area.select();notify('请长按选中的文字复制。')}}
    function field(parent,label,value,textarea=false){const row=el('label',null,'field');row.append(el('span',label));const input=el(textarea?'textarea':'input');if(!textarea)input.type='text';input.value=value;input.maxLength=textarea?20000:100;input.spellcheck=false;row.append(input);parent.append(row);return input}
    function fitting(id,seed){
        cleanup();
        let target=seed?.outfitId;
        closeFitting=openFitting({id,current,active:activeUser,getContext,displayName,profile,dataFor,body,el,button,showPanel,back:show,seed,view:image=>view(id,image),
            remaining:()=>target||get(id).outfits.length<50?20:0,
            async store(blob,values,check){
                const image=await storeAsset(blob);
                try{
                    check();
                    const wardrobe=get(id);
                    if(target){
                        const owner=wardrobe.outfits.find(o=>o.id===target);
                        if(!owner)throw Error('原穿搭已删除。');
                        const next=addVersion(owner,{...values,image});
                        put(id,wardrobe);return next;
                    }
                    if(wardrobe.outfits.length>=50)throw Error('衣橱已满');
                    const item=cleanOutfit({...values,image,id:crypto.randomUUID()});
                    wardrobe.outfits.unshift(item);put(id,wardrobe);target=item.id;return item;
                }catch(e){await deleteAsset(image);throw e}
            },
            wear(outfitId,image){
                if(current()!==id)return;
                const wardrobe=get(id);if(image)selectVersion(wardrobe.outfits.find(o=>o.id===outfitId),image);wardrobe.active=outfitId;put(id,wardrobe);
                render();body.closest('.panel')?.classList.add('hidden');cleanup();
            }
        });
    }
    function show(){
        const id=current();if(!id){notify('先在酒馆选一个 user 人设。');return}
        cleanup();showPanel('衣柜 · 当前展示人设');
        body.append(el('p','进入试衣间生图，或手动新建穿搭。每个 User 的衣橱单独保存。','hint'));
        const w=get(id),actions=el('div',null,'row');
        actions.append(button('✧ 试衣间生图',()=>fitting(id)),button('＋ 新建穿搭',()=>edit(id)),button('使用原始立绘',()=>{const next=get(id);next.active='';put(id,next);render();show()}));body.append(actions);
        if(!w.outfits.length)body.append(el('p','还没有穿搭。新建一套，保存图片和生图 tags 吧。'));
        for(const o of w.outfits){
            const card=el('div',null,'card'),image=el('img');image.alt=o.name;
            if(o.image){image.onclick=()=>view(id,o.image);image.style.cursor="zoom-in";card.append(image);readAsset(o.image).then(blob=>{if(!card.isConnected)return;if(blob){const url=URL.createObjectURL(blob);previews.push(url);image.src=url}else image.alt='此设备缺少展示图'})}
            const detail=el('div');detail.append(el('strong',o.name+(o.image?' · '+(1+o.versions.length)+' 张':'')),el('small',o.positive||'尚未填写正向 tags'));
            const row=el('div',null,'row');if(o.image)row.append(button('大图与猫猫工具',()=>view(id,o.image)));row.append(button(w.active===o.id?'正在穿着':'换装展示',()=>{const next=get(id);next.active=o.id;put(id,next);render();show()}),button('编辑',()=>edit(id,o.id)),button('复制正向',()=>copy(o.positive)),button('复制负向',()=>copy(o.negative)));
            detail.append(row);card.append(detail);body.append(card);
        }
        const backups=el('div',null,'row');backups.append(button('导出衣柜（含图片）',()=>exportAll(id)),button('导入衣柜',()=>importAll(id)));body.append(backups,el('p','图片仅保存在当前浏览器。衣柜导出不含引用的聊天原文。换设备前请导出衣柜；原有“布景包”不包含衣柜。','hint'));
    }
    function edit(id,outfitId=''){
        cleanup();showPanel(outfitId?'编辑穿搭':'新建穿搭');
        const original=get(id).outfits.find(o=>o.id===outfitId),draft=cleanOutfit(original||{id:crypto.randomUUID(),name:'新穿搭'});
        const form=el('form'),name=field(form,'穿搭名称',draft.name),positive=field(form,'NovelAI 正向 tags（Prompt）',draft.positive,true),negative=field(form,'NovelAI 负向 tags（UC）',draft.negative,true);
        positive.placeholder='1girl, white dress, ...';negative.placeholder='lowres, ...';
        for(const person of draft.characters){
            const pos=field(form,person.name+' · 外貌及角色 Tags',person.prompt,true);
            const neg=field(form,person.name+' · 角色负向',person.negative_prompt,true);
            pos.oninput=()=>person.prompt=pos.value;neg.oninput=()=>person.negative_prompt=neg.value;
        }
        const copies=el('div',null,'row');copies.append(button('复制正向',()=>copy(positive.value)),button('复制负向',()=>copy(negative.value)));form.append(copies);
        const preview=el('img',null,'outfit-preview');preview.alt='穿搭展示图';preview.hidden=true;form.append(preview);
        let pending=null,clear=false,busy=false,loading=false,uploadRevision=0;
        const previewBlob=blob=>{cleanup();const url=URL.createObjectURL(blob);previews.push(url);preview.src=url;preview.hidden=false};
        if(draft.image)preview.onclick=()=>{
            if(pending||busy||loading||clear)return;
            if(!confirm('打开已保存的图片？在大图中保存修改后会返回衣橱，表单中未保存的改动不会保留。'))return;
            view(id,draft.image);
        };
        if(draft.image)readAsset(draft.image).then(blob=>{if(blob&&form.isConnected&&!pending&&!clear)previewBlob(blob)});
        const label=el('label','上传展示图（PNG / JPG / WebP，8 MB 以内）','file'),upload=el('input');upload.type='file';upload.accept='image/png,image/jpeg,image/webp';label.append(upload);form.append(label);
        upload.onchange=async()=>{const file=upload.files[0];if(!file)return;if(file.size>8*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){notify('请选 8 MB 以内的 PNG、JPG 或 WebP 图片。');return}const token=++uploadRevision;loading=true;submit.disabled=true;try{const image=await createImageBitmap(file);image.close();if(!form.isConnected||token!==uploadRevision)return;pending=file;clear=false;previewBlob(file)}catch{notify('这张图片无法读取。')}finally{if(token===uploadRevision){loading=false;submit.disabled=busy}}};
        const request=field(form,'穿搭描述',draft.description||'',true);
        form.append(button('用现有 Tags 直接生图',()=>{
            if(busy||loading)return;
            if(!positive.value.trim())return notify('请先填写正向 Tags');
            if(pending&&!confirm('未保存的上传图片不会带入，继续吗？'))return;
            fitting(id,{outfitId:original?.id,name:name.value,description:request.value,direct:true,positive:positive.value,negative:negative.value,characters:draft.characters});
        }));
        form.append(button('进入试衣间生图',()=>{
            if(busy||loading)return;
            if((pending||clear||positive.value!==draft.positive||negative.value!==draft.negative)&&!confirm('试衣间只带入名称和穿搭描述。未保存的手动改动将丢失，继续吗？'))return;
            fitting(id,{outfitId:original?.id,name:name.value,description:request.value});
        }));
        form.append(button('移除展示图',()=>{if(draft.image&&!confirm('保存后移除当前展示图，其他版本保留。继续？'))return;uploadRevision++;loading=false;submit.disabled=busy;pending=null;clear=true;cleanup();preview.hidden=true;upload.value=''}));
        const row=el('div',null,'row'),submit=el('button','保存穿搭');submit.type='submit';row.append(submit,button('取消',show));form.append(row);
        form.onsubmit=async e=>{e.preventDefault();if(busy||loading)return;busy=true;submit.disabled=true;let created='';try{const w=get(id);if(!original&&w.outfits.length>=50)throw Error('每个人设最多保存 50 套穿搭，请先整理衣柜。');if(pending)created=await storeAsset(pending);if(created&&draft.image)draft.versions.push({...draft,versions:undefined});const updated=cleanOutfit({...draft,art:created||clear?undefined:draft.art,name:name.value,description:request.value,positive:positive.value,negative:negative.value,image:created||(clear?'':draft.image)});const at=w.outfits.findIndex(o=>o.id===draft.id);if(at<0)w.outfits.push(updated);else w.outfits[at]=updated;put(id,w);if(clear&&draft.image)await deleteAsset(draft.image);if(current()===id)render();show();notify('穿搭已保存，点击“换装展示”即可使用。')}catch(e){if(created)await deleteAsset(created);notify(e.message||'保存失败')}finally{busy=false;submit.disabled=false}};
        if(original)form.append(button('删除整套穿搭',async()=>{if(busy||!confirm('永久删除「'+draft.name+'」和全部 '+(draft.image?1+draft.versions.length:0)+' 张图片及 tags？'))return;busy=true;const w=get(id);w.outfits=w.outfits.filter(o=>o.id!==draft.id);if(w.active===draft.id)w.active='';put(id,w);await Promise.allSettled([draft,...draft.versions].filter(v=>v.image).map(v=>deleteAsset(v.image)));if(current()===id)render();show()}));
        body.append(form);
    }
    async function exportAll(id){try{const w=get(id),outfits=[];let size=0;async function pack(o){const blob=await readAsset(o.image);if(o.image&&!blob)throw Error('衣柜中有缺失图片，请补齐或移除后再导出。');const image=blob?await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob)}):'';size+=image.length;if(size>40*1024*1024)throw Error('衣柜图片合计过大，请减少图片大小后导出。');return {...o,versions:undefined,art:o.art?{...o.art,excerpt:''}:undefined,image}}for(const o of w.outfits){const packed=await pack(o);packed.versions=[];for(const v of o.versions)packed.versions.push(await pack(v));outfits.push(packed)}const payload={format:'persona-stage-wardrobe',version:1,active:w.active,outfits};const url=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'}));const a=el('a');a.href=url;a.download='千梨镜-衣柜.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);notify('衣柜已导出，包含 tags 和展示图。')}catch(e){notify(e.message||'导出失败')}}
    function importAll(id){const input=el('input');input.type='file';input.accept='.json';input.onchange=async()=>{const file=input.files[0];if(!file)return;const created=[];try{if(file.size>42*1024*1024)throw Error('衣柜文件不能超过 42 MB。');const raw=JSON.parse(await file.text());if(raw?.format!=='persona-stage-wardrobe'||raw.version!==1||!Array.isArray(raw.outfits))throw Error('这不是千梨镜的衣柜文件。');if(get(id).outfits.length+raw.outfits.length>50)throw Error('导入后超过 50 套，请先整理衣柜。');const additions=[];async function unpack(item){const o=cleanOutfit({...item,versions:[]});o.id=crypto.randomUUID();o.image='';if(item.image){if(typeof item.image!=='string'||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(item.image))throw Error('衣柜包含无法识别的图片。');const blob=await(await fetch(item.image)).blob();if(blob.size>8*1024*1024)throw Error('单张展示图不能超过 8 MB。');const decoded=await createImageBitmap(blob);decoded.close();o.image=await storeAsset(blob);created.push(o.image)}return o}for(const item of raw.outfits){const o=await unpack(item);for(const v of item.versions||[])addVersion(o,await unpack(v));additions.push(o)}const w=get(id);if(w.outfits.length+additions.length>50)throw Error('衣柜数量超过限制。');w.outfits.push(...additions);put(id,w);show();notify('已添加到当前人设衣柜，原有穿搭保留。')}catch(e){for(const asset of created)await deleteAsset(asset);notify(e.message||'导入失败')}};input.click()}
    return {show,active,updatePose,cleanup,fittingOpen:()=>!!closeFitting||!!viewer?.busy()};
}
