import {artParams} from './art-view.mjs?v=0433';
import {lorePicker} from './bindings.mjs';
// Only import the installed Meow's stateless modules. Never load its entry point.
export async function loadMeow(){
    const names=['context','appearance','core','advanced','characters','nai-tools','storage'];
    const modules=await Promise.all(names.map(name=>import(new URL('../meow/'+name+'.js',import.meta.url).href)));
    return Object.assign({},...modules);
}
export function buildFittingRequest(api,secondary,parts,appearance,outfit,count,who){
    const selected=parts.filter(p=>p.selected&&p.text.trim()).map(p=>({...p}));
    if(outfit.trim())selected.push({id:'outfit',name:who,part:'本次穿搭（服饰以此为准）',text:outfit.trim()});
    const request=api.buildTagRequest({...secondary,appearance,original_context:''},selected,count);
    const body=JSON.stringify(request);
    if(body.length>150000)throw Error('内容过长，请减少所选文本。');
    return {body,ids:selected.map(p=>p.id),messages:request.messages};
}
async function readPeople(api,c,avatar){
    const ext=c.extensionSettings;
    const state=ext.meow_cast_profiles?.[api.appearanceScope(c)];
    const people=structuredClone(ext.meow_people||{});
    let ids=[...(state?.ids||[])];
    if(!state?.scanned){
        const world=await import('../../../world-info.js');
        const scan=await api.scanAppearance(c,world.getWorldInfoSettings(),{avatar});
        const found=api.mergeAppearanceScan(people,scan.records);
        const copy={ids:[...new Set([...ids,...found])]};
        api.pruneAppearanceScan(people,{},copy,found);
        ids=copy.ids;
    }
    return api.formatAppearanceProfiles(people,ids);
}
export function picturePayload(api,scene,config,advanced){
    const payload=api.buildRequest({...config,prompt:scene.prompt,
        extra_negative:api.combine(config.extra_negative,scene.negative_prompt)});
    let extra=advanced.parameters||'{}';
    const model=advanced.model||'';
    if(scene.characters?.length){
        const parsed=JSON.parse(extra);
        if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('绘图高级参数必须是对象');
        extra=JSON.stringify({...parsed,...api.characterParameters(api.validateCharacters(scene.characters),model||payload.model)});
    }
    if(scene.characters?.length||advanced.transport==='direct'||api.isV5(payload.model)||payload.cfg_rescale!==0||
        payload.variety_boost||model.trim()||Object.keys(JSON.parse(extra)).length)
        payload.direct=api.directRequest(payload,extra,model);
    return payload;
}
export async function applyReferences(api,payload,advanced,list,route,signal){
    const state=list.find(x=>x.id==='meow-tools-state')?.state;
    if(!state?.bad)return;
    const vibes=state.vibeOn===false?[]:(state.vibes||[]).filter(v=>v.enabled!==false);
    const references=(state.references||[]).filter(v=>v.enabled!==false);
    if(!vibes.length&&!references.length)return;
    payload.direct??=api.directRequest(payload,advanced.parameters,advanced.model);
    const model=payload.direct.model;
    if(api.isV4Family(model)&&!api.isV5(model)){
        for(const v of vibes){
            const key=model+'|'+Math.round(v.info*100)/100;
            v.token=v.tokens?.[key]||list.find(x=>x.id===v.libId)?.tokens?.[key]||(v.tokenKey===key?v.token:'');
            if(!v.token){
                if(!v.image)throw Error('氛围参考需要原图。');
                v.token=await route.encode(v.image,v.info,model,signal);
            }
        }
    }
    api.applyTools(payload.direct,{vibes,references});
}

export function openFitting({id,current,active,getContext,displayName,profile,dataFor,body,el,button,showPanel,back,remaining,store,wear,seed,view}){
    showPanel('千梨镜 · 试衣间');
    const wrap=el('div',null,'fitting');body.append(wrap);
    const note=el('p','正在读取猫猫星绘…','hint');note.setAttribute('role','status');
    const panel=el('fieldset'),results=el('div'),stop=button('停止',()=>controller?.abort());
    stop.hidden=true;wrap.append(note,stop,panel,results,button('返回衣橱',back));
    const context=getContext(),key=()=>JSON.stringify([active(),getContext().characterId,getContext().groupId,getContext().getCurrentChatId?.()]);
    const origin=key();
    let controller,closed=false,detach;
    const check=()=>{if(closed||!wrap.isConnected||origin!==key()||current()!==id||controller?.signal.aborted)throw new DOMException('已停止','AbortError')};
    const task=fn=>async()=>{
        if(controller)return;
        controller=new AbortController();stop.hidden=false;panel.disabled=true;
        try{check();await fn(controller.signal)}
        catch(e){note.textContent=e.name==='AbortError'?'已停止，发出的请求仍可能计费。':e.message||'处理失败'}
        finally{stop.hidden=true;panel.disabled=false;controller=null}
    };
    const section=(title,parent=panel)=>{
        const fold=el('details');fold.append(el('summary',title));parent.append(fold);return fold;
    };
    function input(parent,title,value,type='textarea'){
        const label=el('label',null,'field'),node=el(['textarea','select'].includes(type)?type:'input');
        if(node.tagName==='INPUT')node.type=type;
        node.value=value;label.append(el('span',title),node);parent.append(label);return node;
    }
    async function setup(){
        const ext=context.extensionSettings;
        if((!seed?.direct&&!ext.meow_secondary)||!ext.meow)throw Error('请先启用猫猫星绘并刷新酒馆。');
        const sameUser=active()===id;
        const api=await loadMeow().catch(()=>{throw Error('无法加载猫猫组件，请确认猫猫星绘安装目录为 meow。')});
        check();
        const secondary=structuredClone(ext.meow_secondary||{}),base=structuredClone(ext.meow),advanced=structuredClone(ext.meow_advanced||{});
        const tagProfiles=structuredClone(ext.meow_tag_profiles||[]),drawProfiles=structuredClone(ext.meow_presets||[]);
        let parts=[],scenes=[],job;
        const name=input(panel,'穿搭名称',seed?.name||'新穿搭','text');
        const outfit=input(panel,'穿搭描述 · 追加在所选原文最后',seed?.description||'');
        outfit.placeholder='例如：奶白色长裙，粉色针织开衫，松松的麻花辫';
        const people=section('人物档案 · '+displayName(id));
        const appearance=input(people,'本次发送的人物档案（可编辑）','');
        const refresh=async()=>{
            invalidate();
            note.textContent='正在读取坏猫猫人物档案…';
            const text=sameUser?await readPeople(api,getContext(),id).catch(()=> ''):'';check();
            const user=[...new Set([dataFor(id).description,profile(id).description].filter(Boolean))].join('\n');
            appearance.value=[text,user&&!text.includes(user)?displayName(id)+'（本次主角）\n'+user:''].filter(Boolean).join('\n');
            people.open=!appearance.value||!sameUser;
            note.textContent=appearance.value?'请在预览中核对外貌和穿搭。':'人物档案为空，请填写外貌后再生成。';
        };
        people.append(button('读取坏猫猫已选档案',task(refresh)),button('追加千梨镜 User 人设',()=>{
            appearance.value=[appearance.value,profile(id).description||dataFor(id).description].filter(Boolean).join('\n');
            invalidate();
        }));
        people.append(lorePicker(context,el,button,appearance,context.powerUserSettings?.persona_descriptions?.[id]?.lorebook));
        const capture=section('捕捉聊天 · 默认不附聊天');
        const depth=input(capture,'最近消息条数',secondary.context_count||5,'number');
        const list=el('div');
        capture.append(button('捕捉原文',task(async()=>{
            const rules=JSON.parse(secondary.rules||JSON.stringify(api.DEFAULT_RULES));
            parts=api.captureContext(getContext().chat,api.numberIn(depth.value,1,50,'消息条数'),rules);
            list.replaceChildren();
            for(const p of parts){
                const row=el('label',null,'extract'),box=el('input');box.type='checkbox';box.checked=p.selected;
                box.onchange=()=>{p.selected=box.checked};
                row.append(box,el('span',p.name+' · '+p.part+'\n'+p.text));list.append(row);
            }
            invalidate();note.textContent='已捕捉 '+parts.length+' 段，请核对勾选内容。';
        })),list);
        if(!sameUser)capture.remove();
        const options=section('预设与绘图 · '+secondary.model+' / '+base.model);
        function presets(label,items){
            const node=input(options,label,'','select');node.add(new Option('沿用坏猫猫当前设置',''));
            for(const item of items)node.add(new Option(item.name,item.id));return node;
        }
        const tag=presets('生图 Tags 预设',tagProfiles),draw=presets('NovelAI 绘图配置',drawProfiles);
        const count=input(options,'本次张数（1–20）',secondary.image_count||1,'number');
        count.min=1;count.max=20;
        const shared=document.getElementById('meow-panel')?.meowImageRoute;
        const connection=section('NovelAI 通道 · 与猫猫共用');
        const controls=el('div');connection.append(controls);
        if(shared)detach=shared.mount(controls);
        else controls.textContent='请更新猫猫星绘到 0.9.49 后刷新，以便共用直连配置。';
        const preview=section('核对副 API 发送顺序'),raw=el('pre');
        preview.append(raw);
        const scenesBox=el('div'),send=button('② 生成 Tags',task(async signal=>{
            if(!job)throw Error('请先核对发送内容。');
            const selected=job;note.textContent='等待副 API 返回 Tags…';
            const r=await fetch('/api/backends/chat-completions/generate',{method:'POST',headers:getContext().getRequestHeaders(),body:selected.body,signal:AbortSignal.any([signal,AbortSignal.timeout(120000)])});
            if(!r.ok)throw Error('副 API 请求失败 · HTTP '+r.status);
            const choice=(await r.json()).choices?.[0];check();
            if(choice?.finish_reason==='length')throw Error('Tags 输出被截断，请减少张数。');
            scenes=api.parseScenes(choice?.message?.content,selected.ids,selected.count,!!secondary.character_mode);
            renderScenes();
            paint.disabled=false;note.textContent='已生成 Tags，请确认主提示和人物外貌后再出图。';preview.open=false;
        }));
        function renderScenes(){
            scenesBox.replaceChildren();
            scenes.forEach((scene,i)=>{
                const pos=input(scenesBox,(i+1)+' · 正向 Tags',scene.prompt);
                const neg=input(scenesBox,'补充负向 Tags',scene.negative_prompt);
                for(const ch of scene.characters||[]){
                    const cp=input(scenesBox,ch.name+' · 角色外貌 Tags',ch.prompt);
                    const cn=input(scenesBox,ch.name+' · 角色负向',ch.negative_prompt);
                    cp.oninput=()=>ch.prompt=cp.value;cn.oninput=()=>ch.negative_prompt=cn.value;
                }
                pos.oninput=()=>scene.prompt=pos.value;neg.oninput=()=>scene.negative_prompt=neg.value;
            });
        }
        function invalidate(){
            job=null;send.disabled=true;paint.disabled=true;raw.textContent='';scenesBox.replaceChildren();scenes=[];
        }
        const prepare=button('① 预览发送内容',task(async()=>{
            invalidate();
            if(!secondary.secret_id)throw Error('请先在猫猫星绘配置副 API。');
            if(!outfit.value.trim())throw Error('请填写穿搭描述。');
            if(!appearance.value.trim()&&!confirm('人物档案为空，仍然生成吗？'))return;
            const n=api.numberIn(count.value,1,20,'张数');
            if(n>remaining())throw Error('衣橱剩余位置不足，请减少张数。');
            const preset=tagProfiles.find(x=>x.id===tag.value)?.preset||secondary.preset;
            job={...buildFittingRequest(api,{...secondary,preset},parts,appearance.value.trim()?appearance.value+'\n本次只画 '+displayName(id)+'，请将档案中已有的发型、发色、眼睛颜色和辨识特征写成英文 Tags。多角色模式填入对应人物的 prompt，否则填入主 prompt。未提供的特征不猜测。':'',outfit.value,n,displayName(id)),count:n};
            raw.textContent=job.messages.map(m=>m.role+'\n'+m.content).join('\n\n');
            preview.open=true;send.disabled=false;note.textContent='请核对系统预设、人物档案、原文和最后的穿搭。';
        }));
        const paint=button('③ 生图并存入衣橱',task(async signal=>{
            if(!scenes.length||scenes.length>remaining())throw Error('请检查张数和剩余位置。');
            const profile=drawProfiles.find(x=>x.id===draw.value);
            const config=profile?{...base,...api.cleanPreset(profile.settings)}:base;
            const adv=profile?.advanced||advanced;

            const refs=ext.meow_gallery_scope?await api.galleryStore(ext.meow_gallery_scope+':tools').list():[];
            if(!shared)throw Error('请先更新猫猫星绘到 0.9.49 并刷新。');
            const route=shared.snapshot();
            const batch=scenes.map(scene=>{
                const flat=route.url?.endsWith('/images/generations')&&scene.characters?.length;
                return picturePayload(api,flat?{...scene,characters:[],prompt:[scene.prompt,...scene.characters.map(c=>c.prompt)].join(', ')}:scene,config,adv);
            });
            if(route.url)for(const payload of batch)payload.direct??=api.directRequest(payload,adv.parameters,adv.model);
            check();
            if(!confirm((route.url?'第三方：'+route.url:'官方通道')+' · 生成 '+batch.length+' 张图并存为同套穿搭的不同版本，可能消耗 NovelAI 额度。继续吗？'))return;
            for(const [i,payload] of batch.entries()){
                check();route.verify();const timed=AbortSignal.any([signal,AbortSignal.timeout(180000)]);
                note.textContent='正在生成 '+(i+1)+' / '+batch.length;
                await applyReferences(api,payload,adv,refs,route,timed);check();route.verify();
                const src=payload.direct?await route.image(payload.direct,timed):await api.requestImage(payload,getContext().getRequestHeaders(),timed);
                check();const blob=await (await fetch(src)).blob();
                if(blob.size>8*1024*1024)throw Error('图片超过衣柜 8 MB 限制。');
                const bitmap=await createImageBitmap(blob);bitmap.close();check();
                const title=(name.value.trim()||'新穿搭')+(batch.length>1?' · '+(i+1):'');
                const item=await store(blob,{name:title,description:outfit.value,positive:scenes[i].prompt,negative:scenes[i].negative_prompt,characters:scenes[i].characters,
                    art:{payload:artParams(payload),original:scenes[i],title:scenes[i].title||title,memory:outfit.value,
                        excerpt:seed?.direct?'':parts.filter(p=>p.selected).map(p=>p.text).join('\n'),
                        tag:seed?.direct?'现有 Tags':tagProfiles.find(v=>v.id===tag.value)?.name||'猫猫当前预设',draw:profile?.name||config.model}},check);
                paint.disabled=true;
                check();const image=el('img',null,'outfit-preview');image.src=src;image.alt=title;
                if(view){
                    image.onclick=()=>{if(!controller)view(item.image)};
                    image.style.cursor='zoom-in';
                }
                results.prepend(image,button('试穿 · '+title,()=>wear(item.id,item.image)),...(view?[button('大图与猫猫工具',()=>{if(!controller)view(item.image)})]:[]));
                results.scrollIntoView({block:'nearest'});
            }
            note.textContent='已存入衣橱，点试穿即可展示。';paint.disabled=true;
        }));
        if(seed?.direct){
            scenes=[{prompt:seed.positive,negative_prompt:seed.negative,characters:seed.characters}];
            people.remove();capture.remove();preview.remove();tag.parentElement.remove();count.parentElement.remove();
            options.querySelector('summary').textContent='NovelAI 绘图配置';
            renderScenes();paint.textContent='用现有 Tags 生图';
            note.textContent='跳过副 API，只调用绘图通道。生成后保留原图，同套图片可左右滑动切换。';
            panel.append(scenesBox,paint);
            setTimeout(()=>{if(!closed&&paint.isConnected)paint.click()},0);return;
        }
        panel.append(prepare,send,scenesBox,paint);
        panel.addEventListener('input',e=>{
            if(!scenesBox.contains(e.target)&&!controls.contains(e.target)&&![name,draw,depth].includes(e.target))invalidate();
        });
        invalidate();note.textContent='只在千梨镜内使用。每张图单独存为新穿搭。';
        if(secondary.appearance_enabled!==false||!sameUser)await refresh();
        else{people.open=true;note.textContent='猫猫自动捕捉已关闭，可手动添加所选 User 人设。'}
    }
    task(setup)();
    return ()=>{closed=true;detach?.();controller?.abort();wrap.querySelectorAll('input[type=password]').forEach(n=>n.value='')};
}
