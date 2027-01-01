import {filterChats} from './chat-owner.mjs?v=0436';
import {mountPictures,currentPreview} from './art-view.mjs?v=0433';
import {lorePicker} from './bindings.mjs';
import {daysTogether,localDay,promptFor,moodOf} from './journal.mjs?v=0428';
import {isChar,pairKey} from './rooms.mjs?v=0411';

export async function chatFiles(c,avatar,fetcher=fetch,signal){
    if(!avatar||!c.characters.some(ch=>ch?.avatar===avatar))throw Error('未找到角色卡');
    const response=await fetcher('/api/characters/chats',{method:'POST',headers:c.getRequestHeaders(),
        signal,body:JSON.stringify({avatar_url:avatar,simple:true})});
    if(!response.ok)throw Error('无法获取存档');
    const data=await response.json();
    if(!data||data.error)throw Error('未找到存档目录');
    return [...new Set(Object.values(data).map(v=>v?.file_name?.replace(/\.jsonl$/i,'')).filter(Boolean))].reverse();
}
export function correspondents(members){
    if(members?.length!==2||members.filter(isChar).length!==1)return null;
    return {user:members.find(x=>!isChar(x)),avatar:members.find(isChar).slice(5)};
}
export function mailboxes(members,letters){
    const pair=correspondents(members),result=[];
    if(!pair)return result;
    for(const [key,items] of Object.entries(letters||{})){
        let tuple;
        try{tuple=JSON.parse(key)}catch{continue}
        if(!Array.isArray(tuple)||tuple.length!==3||tuple[0]!==pair.user||tuple[1]!==pair.avatar||!Array.isArray(items))continue;
        const mail=items.filter(x=>typeof x?.text==='string');
        if(mail.length)result.push({chat:tuple[2],mail});
    }
    return result;
}
export async function setHallPhoto({albumId,room,members,itemId,asset,settings,save,readAsset,storeAsset,deleteAsset,valid}){
    if(!room?.duo||members?.length!==2)throw Error('请在双人展厅里设置合照。');
    const key=pairKey(members),previous=room.pairs?.[key];
    const records=()=>settings.pairAlbums?.[albumId||key]||[];
    // sourceIllustration is the persisted source asset ID from 0.4.15.
    const owns=(record,id)=>record.type==='photo'?record.asset===id:
        record.type==='moment'&&record.illustrations?.includes(id);
    function check(){
        if(!valid()||room.pairs?.[key]!==previous||!records().some(x=>x.id===itemId&&owns(x,asset)))
            throw Error('展厅或原图已变化，请重新选择。');
    }
    check();
    if(previous?.photo&&previous.sourceIllustration===asset&&await readAsset(previous.photo)){
        check();room.pairs[key]={...previous,joint:true};save();return false;
    }
    const blob=await readAsset(asset);
    if(!blob)throw Error('本机找不到这张图片，原合照未更换。');
    check();
    const copy=await storeAsset(blob);
    let archived=false,discard='';
    try{
        check();
        const old=previous?.photo;
        if(old&&old!==asset&&!records().some(x=>x.asset===old||x.illustrations?.includes(old))){
            if(previous.sourceIllustration&&records().some(x=>owns(x,previous.sourceIllustration))){
                discard=old;
            }else{
                records().unshift({type:'photo',id:crypto.randomUUID(),asset:old,date:localDay(),text:room.title+' · 原展厅合照'});
                archived=true;
            }
        }
        room.pairs??={};
        room.pairs[key]={...previous,photo:copy,sourceIllustration:asset,joint:true};
        try{save()}catch(e){
            if(previous)room.pairs[key]=previous;else delete room.pairs[key];
            if(archived)records().shift();
            throw e;
        }
    }catch(e){await deleteAsset(copy).catch(()=>{});throw e}
    if(discard)await deleteAsset(discard).catch(()=>{});
    return archived;
}

// Only remove files that no other album still references.
export function removeBook(settings,members,id){
    const pair=correspondents(members),root=pairKey(members),books=settings.albumShelf?.[root]||[];
    const book=books.find(b=>b.id===id);
    if(id!==root&&!book)throw Error('纪念册已变化，请重新打开书架。');
    const files=rows=>rows.flatMap(r=>[r.asset,...(r.illustrations||[]),...(r.artHistory||[]).map(h=>h.asset)]).filter(Boolean);
    const assets=new Set(files(settings.pairAlbums?.[id]||[]));
    delete settings.pairAlbums?.[id];
    delete settings.loveStarts?.[id];
    if(id===root)(settings.removedOriginals??={})[root]=true;
    else settings.albumShelf[root]=books.filter(b=>b.id!==id);
    if(settings.mailBook===id)settings.mailBook='';
    if(pair)for(const k of Object.keys(settings.journalChats||{})){
        let parts;
        try{parts=JSON.parse(k)}catch{continue}
        if(!Array.isArray(parts)||parts[0]!==pair.user||parts[1]!==pair.avatar)continue;
        if(book?book.chat===parts[2]:!books.some(b=>b.chat===parts[2]))delete settings.journalChats[k];
    }
    for(const rows of Object.values(settings.pairAlbums||{}))
        for(const a of files(rows||[]))assets.delete(a);
    return [...assets];
}

export function createAlbum({getContext,hall,settings,save,el,button,name,notify,readAsset,storeAsset,deleteAsset,write,journal,illustrator,cover,done}){
    const album=el('section',null,'keepsake'),title=el('strong'),tabs=el('div',null,'book-tabs'),page=el('div',null,'book-page');
    const header=el('div',null,'book-heading');
    header.append(title,button('回展厅',()=>{close();done()}));
    album.hidden=true;album.append(header,tabs,page);hall.append(album);
    let members=[],key='',tab=0,scene={},version=0,urls=[],index=0;
    const data=()=>settings.pairAlbums?.[key]||[];
    let scanController;
    function clear(){
        scanController?.abort();scanController=null;
        version++;urls.forEach(url=>URL.revokeObjectURL(url));urls=[];
        page.replaceChildren();page.scrollTop=0;
    }
    function close(){
        clear();album.hidden=true;key='';members=[];scene={};
        for(const child of hall.children)if(child!==album)child.inert=false;
    }
    let hallScope;
    function open(pair,cfg,scope){
        hallScope=scope;
        if(pair?.length!==2)return;
        members=[...pair];key=pairKey(pair);scene=cfg;index=0;
        title.textContent=members.map(name).join(' × ');
        for(const child of hall.children)if(child!==album)child.inert=true;
        album.hidden=false;pairId=key;shelf();
    }
    let bound='',pairId='',uploads=0;
    const backShelf=button('书架',shelf);header.insertBefore(backShelf,header.lastChild);
    const mailboxList=()=>mailboxes(members,settings.letters).filter(b=>!bound||b.chat===bound);
    function shelf(){
        clear();tab=-1;key=pairId;bound='';tabs.hidden=backShelf.hidden=true;
        const token=version,pair=correspondents(members);
        title.textContent=members.map(name).join(' × ');
        if(hallScope){
            const scope=hallScope,picker=el('select');
            picker.setAttribute('aria-label','本厅配对');
            for(const choice of scope.choices){
                const text=choice.members.map(id=>(isChar(id)?'Char · ':'User · ')+name(id)).join(' × ');
                picker.add(new Option(text,choice.id));
            }
            picker.value=scope.focus;
            picker.onchange=()=>{if(token===version)scope.select(picker.value)};
            page.append(field(scope.title+' · 本厅配对',picker));
        }
        const openBook=book=>{
            key=book.id;bound=book.chat;
            if(settings.mailBook!==(bound?book.id:'')){settings.mailBook=bound?book.id:'';save()}
            title.textContent=book.name;tabs.hidden=backShelf.hidden=false;index=0;show(0);
        };
        const books=settings.albumShelf?.[pairId]||[];
        const shelfList=el('div',null,'ql-books');
        const original=!settings.removedOriginals?.[pairId]||settings.pairAlbums?.[pairId]?.length;
        const visible=original?[{id:pairId,name:'初见 · 原纪念册',chat:''},...books]:books;
        for(const b of visible){
            const btn=button('',()=>openBook(b));
            btn.append(el('strong',b.name),el('small',b.chat||'未分档 · 保留旧内容'),el('small',(settings.pairAlbums?.[b.id]?.length||0)+' 条珍藏'));
            const slot=el('div',null,'ql-book-slot');
            const remove=button('删除本册',async()=>{
                if(token!==version)return;
                if(uploads||journal.busy()||illustrator.busy())return notify('正在保存照片、整理回忆或绘图，请完成后再删除。');
                if(!confirm('删除《'+b.name+'》？'+(b.chat?'\n绑定存档 · '+b.chat:'')+'\n本册照片、插画、回忆、纪念日和手写信将永久删除，并停止本册续记。酒馆聊天、羁绊信件、展厅合照和其他册保留。'))return;
                const assets=removeBook(settings,members,b.id);
                save();shelf();
                const results=await Promise.allSettled(assets.map(async a=>deleteAsset(a)));
                notify(results.some(r=>r.status==='rejected')?'已删除本册，部分本机图片清理失败。':'已删除《'+b.name+'》');
            });
            remove.classList.add('ql-book-remove');
            remove.setAttribute('aria-label','删除纪念册 '+b.name);
            slot.append(btn,remove);shelfList.append(slot);
        }
        page.append(shelfList);
        const draft=el('details'),label=el('input'),select=el('select'),hint=info('');
        label.placeholder='给这本纪念册起名';label.maxLength=60;
        draft.append(el('summary','＋ 新建纪念册'),field('书名',label));
        let loading=false;
        if(pair){
            const c=getContext(),card=c.characters.find(x=>x?.avatar===pair.avatar);
            select.disabled=true;
            draft.append(field('绑定聊天存档 · '+name(pair.user)+' × '+(card?.name||pair.avatar),select),hint);
            const reload=button('刷新存档',load);
            draft.append(reload);
            let loaded=false;
            async function load(){
                if(loading||token!==version)return;
                loading=true;reload.disabled=true;select.disabled=true;
                const previous=select.value;
                select.replaceChildren();hint.textContent='正在读取 '+pair.avatar+' 的存档…';
                try{
                    scanController=new AbortController();
                    const signal=scanController.signal;
                    const list=await chatFiles(c,pair.avatar,fetch,signal);
                    if(token!==version)return;
                    const {matches:files,totals}=await filterChats(c,pair,list,signal,(done,total)=>{
                        hint.textContent='正在识别存档中的 User · '+done+' / '+total;
                    });
                    if(token!==version)return;
                    select.add(new Option(files.length?'请选择存档':'没有确认属于这对的存档',''));
                    for(const file of files)select.add(new Option(file,file));
                    select.value=files.includes(previous)?previous:files.length===1?files[0]:'';
                    select.disabled=!files.length;loaded=true;
                    hint.textContent='本对 '+files.length+' 个存档。'+(totals.mixed?' 多人或身份冲突 '+totals.mixed+' 个。':'')+
                        (totals.unknown?' 无法确认 '+totals.unknown+' 个。':'')+(totals.failed?' 读取失败 '+totals.failed+' 个，可刷新重试。':'');
                }catch{
                    if(token===version)hint.textContent='无法读取这张角色卡的存档，请点刷新存档重试。';
                }finally{loading=false;reload.disabled=false}
            }
            draft.ontoggle=()=>{if(draft.open&&!loaded)return load()};
        }
        draft.append(button('创建并打开',()=>{
            if(token!==version)return;
            if(pair&&loading)return notify('正在识别聊天存档。');
            if(pair&&select.disabled)return notify('没有可绑定的存档，请检查 User 后刷新。');
            const chat=pair?select.value:'';
            if(pair&&!chat)return notify('请先选择聊天存档');
            if(chat&&books.some(b=>b.chat===chat))return notify('这个聊天已在书架上。');
            const book={id:JSON.stringify(['book',pairId,crypto.randomUUID()]),chat,name:label.value.trim()||chat||'未名手札'};
            if(pair&&chat){
                const source=JSON.stringify([pair.user,pair.avatar,chat]);
                const moments=(settings.pairAlbums?.[pairId]||[]).filter(r=>r.source===source);
                if(moments.length){
                    settings.pairAlbums[book.id]=moments.map(r=>({...r,illustrations:[],artHistory:[]}));
                    draft.querySelector('summary').textContent='已复制原册中对应的回忆文字';
                }
            }
            settings.albumShelf??={};settings.albumShelf[pairId]=[...books,book];save();openBook(book);
        }));
        page.append(draft);
    }
    function info(text){return el('p',text,'book-info')}
    function field(label,node){const f=el('label',label);f.append(node);return f}
    function dateInput(value){
        const d=new Date(),input=el('input');input.type='date';
        input.value=value||[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');return input;
    }
    function persist(target,records){
        settings.pairAlbums??={};settings.pairAlbums[target]=records;save();
    }
    function add(target,items){persist(target,[...items,...(settings.pairAlbums?.[target]||[])])}
    function remove(item){
        if(!confirm(item.illustrations?.length?'删除这段回忆及其中的全部插画？':item.asset?'从纪念册删除这张照片和题记？':'从纪念册删除这条记录？'))return;
        persist(key,data().filter(x=>x.id!==item.id));
        for(const asset of item.illustrations||[])deleteAsset(asset).catch(()=>notify('插画清理失败。'));
        if(item.asset)deleteAsset(item.asset).catch(()=>notify('记录已删除，本机图片清理失败。'));
        show(tab);
    }
    function show(n){
        clear();tab=n;
        [...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)));
        if(n===0)photos();else if(n===1)dates();else if(n===2)letters();else if(n===3)timeline();else scan();
    }
    for(const [i,label] of ['相册','纪念日','书信','时间轴'].entries())tabs.append(button(label,()=>show(i)));
    async function picture(asset,container){
        const token=version,placeholder=info('正在翻开照片…');container.append(placeholder);
        const blob=await readAsset(asset).catch(()=>null);
        if(token!==version)return;
        if(!blob){placeholder.textContent='当前浏览器里没有这张照片。';return}
        const img=el('img');img.alt='纪念照片';img.src=URL.createObjectURL(blob);urls.push(img.src);
        img.onerror=()=>img.replaceWith(info('图片无法显示。'));placeholder.replaceWith(img);
    }
    function coverButton(item,asset,removeButton){
        const use=button('设为本厅合照',async()=>{
            use.disabled=true;if(removeButton)removeButton.disabled=true;use.textContent='正在布展…';
            try{await cover([...members],item.id,asset,key)}
            catch(e){notify(e.message||'未能保存合照，请检查本机存储空间。')}
            finally{use.disabled=false;if(removeButton)removeButton.disabled=false;use.textContent='设为本厅合照'}
        });
        use.className='set-hall-cover';
        return use;
    }
    function memoryArt(item,card){
        const host=el('div',null,'moment-art'),images=el('div'),tools=el('div');
        host.append(images,tools);card.append(host);
        const pair=correspondents(members),origin=key,stamp=version;
        const valid=()=>stamp===version&&key===origin&&data().includes(item);
        const display=mountPictures({getContext,collect:()=>collect.click(),item,images,el,button,info,picture,readAsset,notify,save,valid,
            coverButton:cover?coverButton:null,stop:()=>illustrator.stop(),
            remove(id){
                if(!valid()||illustrator.busy()||!confirm('删除这幅插画和对应的 tags 记录？其他版本与文字会保留。'))return false;
                item.illustrations=item.illustrations.filter(x=>x!==id);
                item.artHistory=(item.artHistory||[]).filter(x=>x.asset!==id);
                save();deleteAsset(id).catch(()=>notify('图片清理失败。'));return true;
            },
            redraw(row,progress){
                const task=illustrator.preview(pair,origin,item);
                return task.draw('','',progress,{reuse:structuredClone(row.scene),tag:row.tagId,source:row,excerpt:row.excerpt});
            }
        });
        if(!illustrator||!pair)return;
        const collect=button('收回星绘预览',async()=>{
            collect.disabled=true;
            let asset;
            try{
                const {blob,payload,scene}=await currentPreview(getContext().extensionSettings);
                if(!valid()||!confirm('将猫猫星绘当前预览图另存到「'+item.title+'」？原图保留。'))return;
                asset=await storeAsset(blob);
                if(!valid())return;
                (item.illustrations??=[]).push(asset);
                (item.artHistory??=[]).push({asset,date:new Date().toISOString(),tag:'星绘预览',draw:payload.model||'猫猫工具',payload,scene});
                save();asset=null;display();notify('已收进这段回忆。');
            }catch(e){notify(e.message)}
            finally{collect.disabled=false;if(asset)deleteAsset(asset).catch(()=>{})}
        });
        host.append(collect);
        const launch=button(item.artHistory?.length?'插画记录与重绘':'✧ 双人纪念插画',()=>{
            try{
                const task=illustrator.preview(pair,key,item);
                const details=el('div',null,'moment-draft'),user=el('textarea'),char=el('textarea');
                const status=info('副 API · '+task.model+' ｜ '+task.channel+'。生成新 Tags 时发送下方人设、回忆及选取的原文。历史重绘只调绘图通道。');
                user.value=task.cast.userText;char.value=task.cast.charText;
                user.rows=char.rows=4;user.placeholder=char.placeholder='没有读到人设，请补充外貌或设定';
                const c=getContext(),profile=c.characters.find(v=>v?.avatar===pair.avatar);
                const tag=el('select'),draw=el('select'),history=el('select'),excerpt=el('textarea');
                for(const [node,choices] of [[tag,task.tags],[draw,task.presets]]){
                    node.add(new Option('沿用猫猫当前设置',''));
                    for(const choice of choices)node.add(new Option(choice.name,choice.id));
                }
                const old=(item.artHistory||[]).filter(r=>r.scene&&item.illustrations?.includes(r.asset));
                history.add(new Option('根据回忆生成新 Tags',''));
                old.forEach((r,i)=>history.add(new Option('第 '+(i+1)+' 版 · '+r.tag+' / '+r.draw,String(i))));
                const rerun=el('div');rerun.hidden=true;
                let reuse;
                history.onchange=()=>{
                    const r=history.value===''?null:old[Number(history.value)];reuse=r?structuredClone(r.scene):null;
                    rerun.hidden=!reuse;rerun.replaceChildren();if(!reuse)return;
                    draw.value=r.drawId||'';tag.value=r.tagId||'';
                    for(const person of [reuse,...(reuse.characters||[])]){
                        for(const [k,n] of [['prompt','正向'],['negative_prompt','负向']]){
                            const input=el('textarea');input.value=person[k]||'';input.oninput=()=>person[k]=input.value;
                            rerun.append(field((person.name||'画面')+' · '+n,input));
                        }
                    }
                };
                excerpt.value=item.excerpt||'';excerpt.placeholder='可选，添加本段聊天前后文';
                const source=JSON.parse(item.source);
                const load=button('读取回忆前后各两条消息',async()=>{
                    try{
                        const r=await fetch('/api/chats/get',{method:'POST',headers:c.getRequestHeaders(),body:JSON.stringify({ch_name:profile.name,avatar_url:pair.avatar,file_name:source[2]})});
                        if(!r.ok)throw Error();
                        const rows=await r.json();if(!Array.isArray(rows))throw Error();
                        if(rows.length&&!('mes' in rows[0]))rows.shift();
                        const at=item.at-1;
                        excerpt.value=rows.slice(Math.max(0,at-2),at+3).filter(m=>!m.is_system&&!m.is_hidden&&!m.extra?.is_hidden&&!m.extra?.meow&&m.mes).map(m=>m.name+'：'+m.mes).join('\n').slice(0,16000);
                        if(!excerpt.value)throw Error();
                    }catch{notify('未读取到这段聊天，请手动补充。')}
                });
                const cancel=button('收起',()=>tools.replaceChildren(launch));
                const stop=button('停止',()=>{illustrator.stop();stop.disabled=true});
                const send=button('生成并存入这段回忆',async()=>{
                    if(illustrator.busy())return notify('上一幅插画还在生成。');
                    send.disabled=cancel.disabled=user.disabled=char.disabled=true;stop.disabled=false;stop.hidden=false;
                    try{
                        const success=await task.draw(user.value,char.value,msg=>status.textContent=msg,{tag:tag.value,draw:draw.value,excerpt:excerpt.value,reuse:reuse?structuredClone(reuse):null});
                        if(success&&valid()&&host.isConnected){launch.textContent="插画记录与重绘";display();tools.replaceChildren(launch)}
                    }catch(e){
                        const msg=e.name==='AbortError'?'生成已停止，已发送的请求仍可能计费。':e.message||'插画生成失败';
                        status.textContent=msg;if(!host.isConnected)notify(msg);
                    }finally{send.disabled=cancel.disabled=user.disabled=char.disabled=false;stop.hidden=true}
                });
                stop.hidden=true;
                details.append(status,field('User · '+task.cast.user,user),lorePicker(c,el,button,user,c.powerUserSettings?.persona_descriptions?.[pair.user]?.lorebook),field('Char · '+task.cast.character,char),
                    lorePicker(c,el,button,char,profile?.data?.extensions?.world,profile),load,field('原文上下文 · 可删改',excerpt),
                    field('Tags 预设',tag),field('绘图预设',draw),field('历史版本 · 复用 Tags 重绘',history),rerun,send,cancel,stop);
                tools.replaceChildren(details);
            }catch(e){notify(e.message)}
        });
        tools.append(launch);
    }
    function timeline(){
        const start=dateInput(settings.loveStarts?.[key]),counter=el('strong',null,'love-days');
        start.value=settings.loveStarts?.[key]||'';start.max=localDay();
        function count(){
            const days=daysTogether(start.value);
            counter.textContent=days>0?'我们相爱的第 '+days+' 天':'从哪一天开始，故事有了我们？';
        }
        start.onchange=()=>{
            if(!start.checkValidity()){start.value=settings.loveStarts?.[key]||'';return notify('起始日不能晚于今天。')}
            settings.loveStarts??={};settings.loveStarts[key]=start.value;save();count();
        };
        count();page.append(counter,field('相爱起始日 · 当天算第 1 天',start));
        if(correspondents(members)&&journal)page.append(button('整理聊天 · 自动续记',()=>show(4)));
        const records=[...data()];
        for(const box of mailboxList())for(const item of box.mail)records.push({...item,type:'mail',chat:box.chat});
        records.sort((a,b)=>localDay(b.date).localeCompare(localDay(a.date)));
        const feed=el('div',null,'love-feed');page.append(feed);
        if(!records.length)feed.append(info('第一段回忆，等你写下。'));
        let cursor=0;
        function more(){
            const end=Math.min(records.length,cursor+12);
            for(;cursor<end;cursor++){
                const item=records[cursor],card=el('article');
                const category={moment:'聊天拾光',date:'纪念日',letter:'手写信',mail:'羁绊来信',photo:'照片'}[item.type];
                card.append(el('small',localDay(item.date)+' · '+category+(item.undated?'（整理日）':'')));
                if(item.type==='photo'){
                    const mat=el('div',null,'book-print');card.append(mat);picture(item.asset,mat);
                    if(cover)mat.append(coverButton(item,item.asset));
                }
                if(item.type==='letter'||item.type==='mail')card.append(paper(item,item.chat|| (item.from?name(item.from):'来信')));
                else if(item.type==='moment'){
                    card.append(el('strong',item.title),el('span',moodOf(item),'mood-chip'),el('p',item.text),el('small','AI 整理 · '+JSON.parse(item.source)[2]+' · 第 '+item.at+' 条'));
                    memoryArt(item,card);
                    const edit=button('修订',()=>{
                        const title=el('input'),text=el('textarea'),day=dateInput(item.date);
                        const mood=el('input');mood.maxLength=12;mood.value=moodOf(item);title.value=item.title;title.maxLength=60;text.value=item.text;text.rows=5;text.maxLength=1500;
                        card.replaceChildren(day,title,field('情绪标签',mood),text,button('保存',()=>{
                            if(!day.value||!text.value.trim())return;
                            Object.assign(item,{mood:mood.value.trim(),title:title.value.trim()||item.title,text:text.value.trim(),date:day.value,undated:false});save();show(3);
                        }),button('取消',()=>show(3)));
                    });
                    card.append(el('div'));card.append(edit,button('移除',()=>remove(item)));
                }else if(item.text)card.append(el('p',item.text));
                feed.append(card);
            }
            if(cursor<records.length){
                const next=button('更早的回忆',()=>{next.remove();more()});feed.append(next);
            }
        }
        more();
    }
    function scan(snapshot){
        const target=snapshot?.target||journal.identity(),albumKey=key,token=version;
        page.append(button('‹ 返回时间轴',()=>show(3)),info('只处理所选存档的可见消息正文。发送到酒馆当前 API，可能消耗额度。AI 摘要可在时间轴修订或删除。'));
        const pair=correspondents(members);
        for(const [k,cfg] of Object.entries(settings.journalChats||{})){
            if(!cfg.auto)continue;
            const [u,a,chat]=JSON.parse(k);if((bound&&bound!==chat)||u!==pair?.user||a!==pair?.avatar)continue;
            page.append(button('关闭续记 · '+chat,()=>{journal.disable(k);show(4)}));
        }
        if(!target||target.album!==key){
            page.append(info('可只读整理已绑定存档，不切换聊天。自动续记需要在对应聊天中开启。'));
            if(pair&&bound)page.append(button('读取本册存档 · '+bound,async()=>{
                try{const history=await journal.history(pair,bound,key);if(token===version){clear();scan(history)}}
                catch(e){notify(e.message)}
            }));
            return;
        }
        const total=snapshot?.total??journal.size();
        page.append(el('h4',target.chat+' · 共 '+total+' 条'));
        if(!snapshot&&!journal.state(target.key)?.auto){
            page.append(button('开启本聊天自动续记',()=>{
                if(!confirm('仅为当前 User 和角色的这条聊天开启。今后每次角色回复完成，会自动将新增对话正文发送给酒馆届时使用的 API，可能持续计费。刷新后仍生效，可随时关闭。继续吗？'))return;
                try{journal.enable(target);show(4)}catch(e){notify(e.message)}
            }));
        }
        if(journal.busy()){
            page.append(info('正在整理聊天…'),button('停止整理',()=>{journal.stop();notify('已请求停止，发出的请求仍可能计费。')}),button('刷新状态',()=>show(4)));return;
        }
        if(!total)return;
        const from=el('input'),to=el('input'),preview=el('div');
        for(const input of [from,to]){input.type='number';input.min=1;input.max=total;input.required=true;input.oninput=()=>preview.replaceChildren()}
        from.value=Math.max(1,total-49);to.value=total;
        page.append(info('默认最近 50 条。可选全部或指定起止编号，已整理且未变化的消息会跳过。'),
            field('从第几条开始',from),field('到第几条结束',to),
            button('全部聊天',()=>{from.value=1;to.value=total;preview.replaceChildren()}),
            button('预览发送内容',()=>{
                if(!from.checkValidity()||!to.checkValidity()||+from.value>+to.value)return notify('请检查消息编号。');
                let job;
                try{job=snapshot?snapshot.plan(+from.value-1,+to.value):journal.plan(albumKey,+from.value-1,+to.value)}catch(e){return notify(e.message)}
                if(job.target.key!==target.key)return notify('聊天已切换，请重新打开。');
                preview.replaceChildren();
                if(!job.parts.length){preview.append(info('这个范围没有待整理的消息。'));return}
                const status=info('预计调用 '+job.parts.length+' 次，展开查看每批内容。');
                const run=button('开始整理',async()=>{
                    if(!confirm('将预览中的内容分 '+job.parts.length+' 批发送给酒馆当前 API，可能消耗额度。要继续吗？'))return;
                    run.disabled=true;from.disabled=to.disabled=true;
                    const stop=button('停止',()=>{journal.stop();stop.disabled=true;status.textContent='已请求停止，发出的请求仍可能计费。'});
                    preview.prepend(stop);
                    try{
                        const added=await journal.run(job,(i,n)=>status.textContent='正在整理 '+i+' / '+n);
                        notify('已收录 '+added+' 个瞬间。');
                        if(version===token)show(3);
                    }catch(e){notify(e.message);if(version===token)show(4)}
                });
                preview.append(status,run);
                for(const [i,batch] of job.parts.entries()){
                    const fold=el('details');fold.append(el('summary','第 '+(i+1)+' 批 · '+(batch[0].i+1)+' – '+(batch.at(-1).i+1)));
                    fold.ontoggle=()=>{if(fold.open&&fold.children.length===1)fold.append(el('p',promptFor(batch)))};
                    preview.append(fold);
                }
            }),preview);
    }
    function photos(){
        const file=el('input'),upload=button('＋ 上传照片',()=>file.click());
        file.type='file';file.multiple=true;file.accept='image/jpeg,image/png,image/webp';file.hidden=true;
        const target=key;
        file.onchange=async()=>{
            const selected=Array.from(file.files||[]);file.value='';if(!selected.length)return;
            uploads++;
            try{
            const items=[];upload.disabled=true;
            for(const [i,f] of selected.entries()){
                upload.textContent='保存中 '+(i+1)+' / '+selected.length;
                if(!file.accept.split(',').includes(f.type)||f.size>8*1024*1024)continue;
                try{
                    const image=await createImageBitmap(f);image.close();
                    const id=crypto.randomUUID(),asset=await storeAsset(f);
                    items.push({id,asset,type:'photo',date:dateInput().value,text:''});
                }catch{}
            }
            if(items.length)add(target,items);
            if(key===target&&tab===0){index=0;show(0)}
            if(items.length!==selected.length)notify('已保存 '+items.length+' 张，其他照片请检查格式、大小或本机空间。');
            }finally{uploads--}
        };
        page.append(file,upload,info('可多选 · PNG / JPG / WebP，每张 8 MB 以内。图片只保存在本机浏览器。'));
        const records=data().filter(x=>x.type==='photo');
        if(!bound&&scene.photo&&!records.some(x=>x.asset===scene.sourceIllustration))records.push({asset:scene.photo,cover:true});
        if(!records.length){page.append(info('把你们的第一张照片放在这里吧。'));return}
        index=Math.min(index,records.length-1);
        const item=records[index],mat=el('div',null,'book-print'),nav=el('div',null,'book-nav');
        const turn=step=>{index=(index+step+records.length)%records.length;show(0)};
        nav.append(button('上一张',()=>turn(-1)),el('span',(index+1)+' / '+records.length),button('下一张',()=>turn(1)));
        if(records.length>1)page.append(nav);
        page.append(mat);picture(item.asset,mat);
        if(item.cover){page.append(info('本厅双人合照 · 在展厅里更换'));return}
        const removePhoto=button('删除照片',()=>remove(item));
        if(cover)mat.append(coverButton(item,item.asset,removePhoto));
        const date=dateInput(item.date),caption=el('textarea');caption.rows=2;caption.maxLength=500;caption.value=item.text;
        caption.placeholder='那天，我们……';
        date.onchange=()=>{item.date=date.value;save()};caption.oninput=()=>{item.text=caption.value;save()};
        page.append(field('拍摄日期',date),field('照片题记 · 自动保存',caption),removePhoto);
    }
    function dates(){
        if(scene.anniversary)page.append(info([scene.relation,scene.anniversary].filter(Boolean).join(' · ')));
        const date=dateInput(),text=el('input');text.maxLength=120;text.placeholder='第一次见面、第一次旅行……';
        page.append(field('纪念日',date),field('想记住的事',text),button('记下这一天',()=>{
            if(!date.value||!text.value.trim())return notify('请填好日期和事件。');
            add(key,[{type:'date',id:crypto.randomUUID(),date:date.value,text:text.value.trim()}]);show(1);
        }));
        for(const item of data().filter(x=>x.type==='date').sort((a,b)=>b.date.localeCompare(a.date))){
            const card=el('article');card.append(el('small',item.date),el('p',item.text),button('移除',()=>remove(item)));page.append(card);
        }
    }
    function paper(item,label,local=false){
        const fold=el('details');fold.append(el('summary','✉ '+label),el('p',item.text));
        if(local)fold.append(button('删除手写信',()=>remove(item)));
        return fold;
    }
    function letters(){
        const pair=correspondents(members);
        if(pair){
            page.append(button('去羁绊收信',()=>write({...pair,chat:bound,book:bound?key:null})),info('已绑定本册时，羁绊只显示对应存档的信件。原信删除后会同步移除。'));
            const boxes=mailboxList();
            if(!boxes.length)page.append(info('还没有收到这位角色的来信。'));
            for(const box of boxes){
                const group=el('details');group.append(el('summary',(box.chat||'默认聊天')+' · '+box.mail.length+' 封'));
                for(const letter of box.mail)group.append(paper(letter,(letter.out?'寄 · ':'来 · ')+(letter.title||letter.text.trim().slice(0,14))));
                page.append(group);
            }
        }else page.append(info('羁绊仅支持 User × Char。这一对可以互写私信。'));
        const from=el('select'),text=el('textarea');text.rows=4;text.maxLength=15000;text.placeholder='见字如晤……';
        for(const id of members){const option=el('option',name(id));option.value=id;from.append(option)}
        page.append(field('手写信 · 写信人',from),text,button('收进纪念册',()=>{
            if(!text.value.trim())return notify('先写下想说的话吧。');
            add(key,[{type:'letter',id:crypto.randomUUID(),from:from.value,date:new Date().toISOString(),text:text.value.trim()}]);show(2);
        }));
        for(const item of data().filter(x=>x.type==='letter'))page.append(paper(item,name(item.from)+' · '+item.text.slice(0,12),true));
    }
    return {open,close,recorded:target=>{
        if(!album.hidden&&key===target&&tab===3&&!page.querySelector('textarea'))show(3);
    },isOpen:()=>!album.hidden,changed:()=>{if(!album.hidden&&tab===2){
        const draft=page.querySelector('textarea'),from=page.querySelector('select');
        const value=draft?.value,author=from?.value;show(2);
        if(value)page.querySelector('textarea').value=value;
        if(author)page.querySelector('select').value=author;
    }}};
}
