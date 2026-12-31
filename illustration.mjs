import {artParams} from './art-view.mjs?v=0431';
import {moodOf} from './journal.mjs?v=0428';
// Reuse only stateless helpers. The Bad Cat panel, archive and request queue are never modified.
import {loadMeow,picturePayload,applyReferences} from './fitting.mjs?v=0428';
import {pairKey} from './rooms.mjs?v=0411';

export function readCast(c,pair,active,profile){
    const power=c.powerUserSettings||{};
    const user=power.personas?.[pair.user]|| (active===pair.user?c.name1:'')||'User';
    const card=c.characters?.find(x=>x?.avatar===pair.avatar);
    if(!card)throw Error('找不到这条回忆对应的角色卡，请刷新角色列表。');
    const userText=power.persona_descriptions?.[pair.user]?.description||
        (active===pair.user?power.persona_description:'')||profile(pair.user)?.description||'';
    const charText=card.description||card.data?.description||c.extensionSettings?.meow_people?.['card:'+pair.avatar]?.text||'';
    return {user,character:card.name||card.data?.name||'Char',userText, charText};
}
function validAlbum(key,pair){
    const base=pairKey([pair.user,'char/'+pair.avatar]);
    if(key===base)return true;
    try{const tuple=JSON.parse(key);return tuple[0]==='book'&&tuple[1]===base}catch{return false}
}
export function belongsTo(item,pair,key){
    if(!pair||item?.type!=='moment'||!validAlbum(key,pair))return false;
    try{
        const tuple=JSON.parse(item.source);
        return Array.isArray(tuple)&&tuple.length===3&&tuple[0]===pair.user&&tuple[1]===pair.avatar;
    }catch{return false}
}
export function illustrationRequest(api,secondary,cast,item){
    if(!cast.userText.trim()||!cast.charText.trim())throw Error('请补齐两个人的人设再生成。');
    if(!secondary?.secret_id)throw Error('请先在猫猫星绘中配置副 API。');
    const appearance=api.formatAppearanceProfiles({
        user:{name:'User · '+cast.user,text:cast.userText},
        char:{name:'Char · '+cast.character,text:cast.charText}
    },['user','char']);
    const parts=[{id:'memory',name:cast.user+' × '+cast.character,part:'双人纪念插画',
        text:[item.title,'情绪：'+moodOf(item),item.text].filter(Boolean).join('\n')}];
    const preset=(secondary.preset||api.TAG_PRESET)+(secondary.character_mode?'\n本次 characters 必须恰好包含两项，依次是 User 与 Char。':'')+'\n本次画一幅双人纪念插画。只画资料中的 User 与 Char，两人同时入画，各自保留外貌特征。画面动作、环境和情绪取自本段回忆，不把名牌、说明或文字画进图里。';
    const request=api.buildTagRequest({...secondary,preset,appearance,original_context:item.excerpt||''},parts,1);
    if(JSON.stringify(request).length>150000)throw Error('人设过长，请在预览中精简。');
    return request;
}
export async function paintMemory({reuse,onScene,onPayload,api,request,characterMode,base,advanced,route,refs,headers,signal,check,progress,fetcher=fetch}){
    const guard=()=>{signal.throwIfAborted();check();route.verify()};
    let scene=reuse;guard();if(!scene){progress('正在生成双人画面 Tags…');
    const response=await fetcher('/api/backends/chat-completions/generate',{method:'POST',headers,body:JSON.stringify(request),
        signal:AbortSignal.any([signal,AbortSignal.timeout(120000)])});
    if(!response.ok)throw Error('副 API 返回 HTTP '+response.status);
    const choice=(await response.json()).choices?.[0];guard();
    if(choice?.finish_reason==='length')throw Error('Tags 输出被截断，未调用绘图服务。');
    [scene]=api.parseScenes(choice?.message?.content,['memory'],1,characterMode);
    if(characterMode&&scene.characters?.length!==2)throw Error('多角色模式未返回两个人物的独立 Tags，未发起绘图。');
    }
    onScene?.(scene);
    // Image-compatible relays consume only the flat prompt, not NovelAI caption arrays.
    const flat=route.url?.endsWith('/images/generations')&&scene.characters?.length;
    const drawing=flat?{...scene,characters:[],prompt:[scene.prompt,...scene.characters.map(x=>x.prompt)].join(', ')}:scene;
    const config=scene.full_prompt?{...base,fixed_positive:'',negative_prompt:'',extra_negative:''}:base;
    const payload=picturePayload(api,drawing,reuse?{...config,seed:-1}:config,advanced);
    if(route.url)payload.direct??=api.directRequest(payload,advanced.parameters,advanced.model);
    const timed=AbortSignal.any([signal,AbortSignal.timeout(180000)]);
    progress('正在画这段回忆…');
    await applyReferences(api,payload,advanced,refs,route,timed);guard();
    onPayload?.(artParams(payload));
    const src=payload.direct?await route.image(payload.direct,timed):await api.requestImage(payload,headers,timed);
    guard();
    if(!/^data:image\/png;base64,iVBOR/.test(src))throw Error('绘图服务没有返回 PNG 图片。');
    const blob=await (await fetcher(src,{signal})).blob();
    if(blob.size>8*1024*1024)throw Error('插画超过 8 MB，未保存。');
    const image=await createImageBitmap(blob);image.close();guard();return blob;
}

export function createIllustrator({getContext,active,profile,settings,save,storeAsset,deleteAsset,notify}){
    let job=null;
    function preview(pair,key,item){
        if(!belongsTo(item,pair,key))throw Error('回忆与人物不匹配。');
        const c=getContext(),cast=readCast(c,pair,active(),profile);
        const ext=c.extensionSettings;
        if(!ext.meow)throw Error('请启用猫猫星绘并设置副 API。');
        const shared=document.getElementById('meow-panel')?.meowImageRoute;
        if(!shared)throw Error('请更新猫猫星绘并刷新酒馆。');
        const route=shared.snapshot();
        const secondary=structuredClone(ext.meow_secondary||{}),base=structuredClone(ext.meow),advanced=structuredClone(ext.meow_advanced||{});
        const scope=ext.meow_gallery_scope;
        const signature=JSON.stringify([item.title,item.mood,item.text]);
        const valid=()=>settings.pairAlbums?.[key]?.find(x=>x.id===item.id&&belongsTo(x,pair,key)&&JSON.stringify([x.title,x.mood,x.text])===signature);
        const tags=structuredClone(ext.meow_tag_profiles||[]),presets=structuredClone(ext.meow_presets||[]);
        async function draw(userText,charText,progress,opts={}){
            if(job)throw Error('已有一张回忆插画正在生成。');
            const controller=new AbortController();job=controller;
            const check=()=>{
                controller.signal.throwIfAborted();
                if(!valid())throw Error('回忆已修改或删除，任务停止。');
            };
            let asset;
            try{
                check();route.verify();
                const api=await loadMeow().catch(()=>{throw Error('无法加载猫猫组件，请检查 meow 安装目录。')});
                const preset=tags.find(v=>v.id===opts.tag),style=presets.find(v=>v.id===opts.draw);
                const params=style?{...base,...api.cleanPreset(style.settings)}:base;
                const request=opts.reuse?null:illustrationRequest(api,{...secondary,preset:preset?.preset||secondary.preset},{...cast,userText,charText},{...item,excerpt:opts.excerpt});
                let generated,payload;
                const refs=scope?structuredClone(await api.galleryStore(scope+':tools').list()):[];
                check();route.verify();
                if(!confirm(opts.reuse?'用已保存的 Tags 和新种子重绘，保留原图。只消耗绘图额度，继续？':'将预览的两份人设、所选原文和这段回忆发给猫猫副 API，再将生成的 Tags 和启用的参考素材发给'+(route.url||'当前 NovelAI 通道')+'生成一张插画，可能消耗两项额度。继续吗？'))return false;
                const blob=await paintMemory({reuse:opts.reuse,onScene:scene=>generated=scene,onPayload:p=>payload=p,api,request,characterMode:!!secondary.character_mode,base:params,advanced:style?.advanced||advanced,route,refs,headers:getContext().getRequestHeaders(),signal:controller.signal,check,progress});
                check();asset=await storeAsset(blob);check();
                const record=valid();record.illustrations??=[];record.illustrations.push(asset);
                (record.artHistory??=[]).push({asset,date:new Date().toISOString(),tag:opts.source?.tag||preset?.name||'猫猫当前预设',draw:style?.name||params.model,tagId:opts.tag,drawId:opts.draw,scene:generated,payload,memory:opts.source?.memory||item.text,excerpt:opts.excerpt||''});
                save();asset=null;notify('插画已存回「'+record.title+'」。');return true;
            }finally{
                job=null;if(asset)deleteAsset(asset).catch(()=>{});
            }
        }
        return {cast,draw,tags,presets,channel:route.url||'当前 NovelAI 通道',model:secondary.model};
    }
    return {preview,busy:()=>!!job,stop:()=>job?.abort()};
}
