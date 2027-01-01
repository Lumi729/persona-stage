// SillyTavern saves persona locks in the header and force_avatar on user turns.
function avatarId(value){
    if(typeof value!=='string'||!value)return '';
    try{
        const url=new URL(value,'https://local.invalid/');
        if(url.pathname.endsWith('/thumbnail')&&url.searchParams.get('type')==='persona')
            return url.searchParams.get('file')||'';
        if(/\/User%20Avatars\//i.test(url.pathname))return decodeURIComponent(url.pathname.split('/').pop());
        if(!/[/:?]/.test(value))return decodeURIComponent(value);
    }catch{}
    return '';
}
export function classifyChat(rows,user,personas={}){
    if(!Array.isArray(rows)||!rows.length)return 'unknown';
    const names=new Map(),ids=new Set();
    for(const [id,label] of Object.entries(personas)){
        if(typeof label!=='string'||!label.trim())continue;
        const name=label.trim();
        names.set(name,names.has(name)?null:id);
    }
    const lock=rows[0]?.chat_metadata?.persona;
    if(typeof lock==='string'&&lock)ids.add(lock);
    let uncertain=false;
    for(const m of rows){
        if(!m?.is_user||m.is_system)continue;
        const avatar=avatarId(m.force_avatar);
        if(avatar){ids.add(avatar);continue}
        const name=typeof m.name==='string'?m.name.trim():'';
        const id=names.get(name);
        if(m.force_avatar)uncertain=true;
        else if(id)ids.add(id);
        else if(!lock||personas[lock]?.trim?.()!==name)uncertain=true;
    }
    if(ids.size>1)return 'mixed';
    if(uncertain||!ids.size)return 'unknown';
    return ids.has(user)?'match':'other';
}

export async function filterChats(c,pair,files,signal,progress=()=>{},fetcher=fetch){
    const card=c.characters.find(ch=>ch?.avatar===pair.avatar);
    if(!card)throw Error('未找到角色卡');
    const result=[],totals={match:0,other:0,mixed:0,unknown:0,failed:0};
    let cursor=0,done=0;
    async function worker(){
        while(cursor<files.length){
            signal.throwIfAborted();
            const index=cursor++,file=files[index];
            let kind;
            try{
                const r=await fetcher('/api/chats/get',{method:'POST',headers:c.getRequestHeaders(),
                    signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),
                    body:JSON.stringify({avatar_url:pair.avatar,ch_name:card.name,file_name:file})});
                if(!r.ok)throw Error();
                const rows=await r.json();
                if(!Array.isArray(rows))throw Error();
                kind=classifyChat(rows,pair.user,c.powerUserSettings?.personas);
            }catch{signal.throwIfAborted();kind='failed'}
            signal.throwIfAborted();
            if(kind==='match')result[index]=file;
            totals[kind]++;progress(++done,files.length);
        }
    }
    await Promise.all([worker(),worker()]);
    return {matches:result.filter(Boolean),totals};
}
