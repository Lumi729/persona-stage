import {mountPictures,currentPreview} from './art-view.mjs?v=0433';
import {paintMemory} from './illustration.mjs?v=0431';
import {loadMeow} from './fitting.mjs?v=0433';
import {addVersion,removeVersion,selectVersion} from './core.mjs?v=0433';

export function outfitRecord(o){
    const scene={title:o.art?.title||o.name,prompt:o.positive,negative_prompt:o.negative,characters:structuredClone(o.characters),full_prompt:!!o.art?.full_prompt};
    return {...o.art,asset:o.image,outfit:o.id,scene,memory:o.art?.memory||o.description};
}
export function setOutfitTags(w,row){
    const owner=w.outfits.find(o=>o.id===row.outfit);
    const o=owner&&[owner,...owner.versions].find(v=>v.image===row.asset);
    if(!o)throw Error('原穿搭已变化，请重新打开。');
    const s=row.scene;
    o.art={...o.art,title:s.title,original:row.original,full_prompt:s.full_prompt};
    o.positive=s.prompt;o.negative=s.negative_prompt;o.characters=s.characters||[];
}
export function closetArt({id,image,current,get,put,body,el,button,readAsset,storeAsset,deleteAsset,getContext,notify,show,render}){
    const root=el('div',null,'closet-art'),images=el('div');root.append(images);body.append(root);
    let controller,changed=false,closed=false;
    const owner=get(id).outfits.find(o=>[o,...o.versions].some(v=>v.image===image));
    if(!owner){root.remove();notify('请先选一套穿搭。');return}
    const rows=[owner,...owner.versions].filter(v=>v.image).map(outfitRecord);
    const item={illustrations:rows.map(r=>r.asset),artHistory:rows};
    const valid=()=>!closed&&root.isConnected&&current()===id;
    function source(asset){
        const row=rows.find(r=>r.asset===asset);
        const group=valid()&&row&&get(id).outfits.find(o=>o.id===owner.id);
        const o=group&&[group,...group.versions].find(v=>v.image===asset);
        if(!o)throw Error('穿搭或 User 已变化，已停止。');
        return o;
    }
    async function append(blob,scene,payload,base,tag,draw){
        const asset=await storeAsset(blob);
        try{
            if(!valid()||controller?.signal.aborted)throw Error('任务已停止。');
            if(base)source(base.image);
            const w=get(id);
            const group=w.outfits.find(o=>o.id===owner.id);
            if(!group)throw Error('穿搭已删除。');
            const o=addVersion(group,{image:asset,
                positive:scene?.prompt,negative:scene?.negative_prompt,characters:scene?.characters,
                art:{payload,original:scene,title:scene?.title||group.name,tag,draw,full_prompt:scene?.full_prompt,
                    memory:base?.art?.memory||group.description,excerpt:base?.art?.excerpt}});
            put(id,w);
            rows.push(outfitRecord(o));item.illustrations.push(asset);changed=true;
            return asset;
        }catch(e){await deleteAsset(asset);throw e}
    }
    async function redraw(row,progress){
        if(controller)throw Error('正在绘图。');
        const base=source(row.asset),ctx=getContext(),ext=ctx.extensionSettings;

        const route=document.getElementById('meow-panel')?.meowImageRoute?.snapshot();
        if(!route||!ext.meow)throw Error('请更新猫猫星绘并检查绘图通道。');
        if(!confirm('使用猫猫当前绘图设置和新种子重绘「'+base.name+'」？仅调用绘图通道，消耗绘图额度，存入本套穿搭并保留原图。'))return false;
        controller=new AbortController();
        try{
            const signal=controller.signal,api=await loadMeow();
            const config=structuredClone(ext.meow),advanced=structuredClone(ext.meow_advanced||{});
            const refs=ext.meow_gallery_scope?await api.galleryStore(ext.meow_gallery_scope+':tools').list():[];
            let payload;
            const scene=structuredClone(row.scene);
            const blob=await paintMemory({api,reuse:scene,base:config,advanced,route,refs,headers:ctx.getRequestHeaders(),signal,
                check:()=>source(row.asset),progress,onPayload:p=>payload=p});
            await append(blob,scene,payload,base,row.tag||'现有 Tags',payload.model);
            return true;
        }finally{controller=null}
    }
    async function collect(){
        try{
            if(!valid()||controller)return;
            const {blob,scene,payload}=await currentPreview(getContext().extensionSettings);
            if(!valid()||!confirm('将猫猫星绘当前预览加入「'+owner.name+'」？'))return;
            const asset=await append(blob,scene,payload,null,'星绘预览',payload.model);
            if(valid())gallery.open(asset);
        }catch(e){notify(e.message)}
    }
    const gallery=mountPictures({standalone:true,item,images,el,button,readAsset,getContext,notify,valid,collect,redraw,
        info:t=>el('p',t,'hint'),stop:()=>controller?.abort(),
        save(row){source(row.asset);const w=get(id);setOutfitTags(w,row);put(id,w);changed=true},
        remove(asset){
            const base=source(asset);
            if(!confirm('只删除「'+base.name+'」中正在查看的这张图？其他图片和穿搭保留。'))return false;
            const w=get(id),o=w.outfits.find(x=>x.id===base.id);
            removeVersion(o,asset);put(id,w);
            item.illustrations=item.illustrations.filter(x=>x!==asset);
            if(!w.outfits.some(x=>[x,...x.versions].some(v=>v.image===asset)))deleteAsset(asset).catch(()=>notify('图片清理失败。'));
            changed=true;return true;
        },
        coverButton:(_,asset)=>button('换装展示',()=>{
            const base=source(asset),w=get(id);selectVersion(w.outfits.find(o=>o.id===base.id),asset);w.active=base.id;put(id,w);changed=true;
            root.querySelector('.ql-art-view').close();
        }),
        onClose(){
            if(!valid())return;
            closed=true;root.remove();
            if(changed){render();show()}
        }
    });
    if(image&&item.illustrations.includes(image))gallery.open(image);

    else{root.remove();notify('未找到这套穿搭的展示图。')}
    return {busy:()=>!!controller,close(){closed=true;controller?.abort();gallery.close();root.remove()}};
}
