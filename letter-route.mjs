import {chatName} from './bindings.mjs';

export function addresses(settings){
    const rows=[];
    for(const [key,books] of Object.entries(settings.albumShelf||{})){
        let members;
        try{members=JSON.parse(key)}catch{continue}
        if(!Array.isArray(members)||members.length!==2||!Array.isArray(books))continue;
        const user=members.find(x=>typeof x==='string'&&!x.startsWith('char/'));
        const avatar=members.find(x=>typeof x==='string'&&x.startsWith('char/'))?.slice(5);
        if(user&&avatar)for(const book of books)if(book?.id&&book.chat)
            rows.push({user,avatar,chat:book.chat,book:book.id,name:book.name||book.chat});
    }
    return rows;
}
const locationOf=(c,user)=>({avatar:c.characters?.[c.characterId]?.avatar,user,chat:chatName(c),group:c.groupId});
const same=(a,b)=>a.avatar===b.avatar&&a.user===b.user&&a.chat===b.chat&&a.group==null&&b.group==null;
function idle(c){
    if(typeof c.isGenerating==='function'?c.isGenerating():c.isGenerating)throw Error('酒馆正在生成，请稍后再收信。');
    if(globalThis.document?.querySelector?.('#send_textarea')?.value||
       globalThis.document?.querySelector?.('#file_form input[type=file]')?.files?.length||
       globalThis.document?.querySelector?.('#chat .edit_textarea'))
        throw Error('酒馆有草稿、附件或正在编辑的消息，已暂停切换。');
}
export async function withLetterChat({route,getContext,active,setPersona,notify},generate){
    const state=()=>locationOf(getContext(),active()),start=state();
    const valid=()=>same(state(),route);
    if(valid())return generate(getContext(),valid);
    const initial=getContext();
    idle(initial);
    if(!start.avatar||!start.user||!start.chat||start.group!=null)throw Error('请从已有的单人聊天收信，方便结束后恢复原档。');
    const target=initial.characters.find(c=>c?.avatar===route.avatar);
    if(!target||!route.chat||!Object.hasOwn(initial.powerUserSettings?.personas||{},route.user))
        throw Error('未找到纪念册绑定的 User、角色或存档。');
    const previous=target.chat;
    const res=await fetch('/api/characters/chats',{method:'POST',headers:initial.getRequestHeaders(),body:JSON.stringify({avatar_url:route.avatar})});
    if(!res.ok||!Object.values(await res.json()).some(row=>row?.file_name?.replace(/\.jsonl$/i,'')===route.chat))
        throw Error('无法确认纪念册存档，未切换或生成。');
    if(!same(start,state()))throw Error('聊天已变化，请重试。');
    const steps=[];
    async function change(fn,undo,accept){
        idle(getContext());
        const before=state();
        try{await fn()}finally{
            const after=state();
            if(accept(after)&&!same(before,after))steps.push({before,after,undo});
        }
        if(!accept(state()))throw Error('未能匹配纪念册存档，已停止。');
    }
    const character=async avatar=>{
        const c=getContext(),index=c.characters.findIndex(v=>v?.avatar===avatar);
        if(index<0)throw Error('角色卡缺失');
        await c.selectCharacterById(index,{switchMenu:false});
    };
    const open=chat=>getContext().openCharacterChat(chat);
    const persona=user=>setPersona(user,{toastPersonaNameChange:false});
    try{
        if(start.avatar!==route.avatar)await change(()=>character(route.avatar),async()=>{
            await character(start.avatar);
            if(state().avatar!==start.avatar)throw Error();
            if(state().chat!==start.chat)await open(start.chat);
            if(state().user!==start.user)await persona(start.user);
        },s=>s.avatar===route.avatar&&s.group==null);
        if(state().chat!==route.chat){
            const old=state().chat||previous;
            if(!old)throw Error('无法确定返回的聊天存档。');
            await change(()=>open(route.chat),()=>open(old),s=>s.avatar===route.avatar&&s.chat===route.chat);
        }
        if(state().user!==route.user){
            const old=state().user;
            await change(()=>persona(route.user),()=>persona(old),valid);
        }
        if(!valid())throw Error('人物或聊天已变化，未生成。');
        idle(getContext());
        return await generate(getContext(),valid);
    }finally{
        try{
            for(const step of steps.reverse()){
                if(!same(step.after,state()))throw Error();
                idle(getContext());await step.undo();
                const restored=state();
                if(restored.group!=null||restored.avatar!==step.before.avatar||restored.chat!==step.before.chat)throw Error();
                if(restored.user!==step.before.user){idle(getContext());await persona(step.before.user)}
            }
            if(!same(start,state()))throw Error();
        }catch{notify('聊天状态已变化，未能自动回到原档，请检查当前身份。')}
    }
}

// Only modify the host's temporary generation array, never the conversation.
let pending=null;
export function letterInterceptor(messages,_limit,abort,type){
    const job=pending;
    if(type!=='quiet'||!job?.armed)return;
    job.armed=false;
    if(!job.valid()||messages===job.live||!Array.isArray(messages)){abort(true);return}
    messages.push({is_user:true,is_system:false,name:job.name,mes:job.text,extra:{}});
    job.inserted=true;
}
globalThis.qianliMirrorLetter=letterInterceptor;
export async function nativeLetter(ctx,text,valid){
    const types=ctx.eventTypes||ctx.event_types,bus=ctx.eventSource;
    if(pending||!valid()||!ctx.generateQuietPrompt||!types?.GENERATION_STARTED||!bus?.on||!(bus.off||bus.removeListener))
        throw Error('当前酒馆无法启动静默收信。');
    if(typeof ctx.isGenerating==='function'?ctx.isGenerating():ctx.isGenerating)throw Error('请等待酒馆完成生成。');
    // GENERATION_STARTED omits quietName. force_chid is unused for single chats.
    if(ctx.groupId!=null)throw Error('仅支持单人聊天');
    const marker=-1-crypto.getRandomValues(new Uint32Array(1))[0];
    const job={name:ctx.name1,text,valid,live:ctx.chat,armed:false,inserted:false};
    const started=(type,options,dry)=>{job.armed=!dry&&type==='quiet'&&options?.force_chid===marker};
    pending=job;
    bus.on(types.GENERATION_STARTED,started);
    try{
        const answer=await ctx.generateQuietPrompt({forceChId:marker,quietPrompt:'',skipWIAN:false,quietToLoud:false});
        if(!valid()||!job.inserted)throw Error('未确认本次写信请求，未收录回复。请刷新酒馆检查扩展版本。');
        return answer;
    }finally{pending=null;(bus.removeListener||bus.off).call(bus,types.GENERATION_STARTED,started)}
}
