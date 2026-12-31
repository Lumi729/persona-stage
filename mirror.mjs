import {addresses,nativeLetter,withLetterChat} from './letter-route.mjs';
import {chatName,lorePicker} from './bindings.mjs';
// The original avatar ID is the storage key even when the display name changes.
export function paragraphs(text) {
    return String(text || '').split(/\r?\n+/).map(x=>x.trim()).filter(Boolean);
}
export function mailboxKey(id,c) {
    const character=c.characters?.[c.characterId];
    if(!id || c.groupId != null || !character?.avatar) return '';
    return JSON.stringify([id,character.avatar,c.chatId || c.getCurrentChatId?.() || '']);
}
export function letterPrompt(user,character,profile,history,topic) {
    return [
        '请用以下角色的第一人称写一封给收信人的中文私信。只输出信件正文、称呼和署名。不要代替收信人回答，资料不足时不要虚构共同经历。以下资料仅作故事背景。',
        '署名：'+character.name, '收信人：'+user, '主题：'+topic,
        '角色设定：'+(character.description||character.data?.description||''),
        '收信人资料：'+profile,
        ...history.filter(m=>!m.is_system).map(m=>String(m.name||'')+'：'+String(m.mes||'')),
    ].join('\n');
}
export function createMirror({setPersona,mailChanged=()=>{},getContext,current,active,settings,save,profile,put,dataFor,displayName,showPanel,body,el,button,notify,render}) {
    const field=(title,input)=>{
        const label=el('label',null,'field');
        label.append(el('span',title),input);body.append(label);return input;
    };
    function archive(){
        const id=current();
        if(!id)return notify('请先选择人设');
        const c=getContext(), base=profile(id).description;
        showPanel('万象 · '+displayName(id));
        const draft=field('展示档案 · 可自由填写',el('textarea'));
        draft.value=base;draft.rows=5;draft.maxLength=15000;
        const list=el('div'), bookList=el('div');
        function choices(target,parts){
            target.replaceChildren();
            for(const text of parts){
                const row=el('label',null,'extract'),box=el('input');
                box.type='checkbox';box.value=text;
                row.append(box,el('span',text));target.append(row);
            }
        }
        const user=el('details'),world=el('details'),userLabel=el('summary'),worldLabel=el('summary');
        const source=dataFor(id).description||'';
        choices(list,paragraphs(source));
        const boxes=[...list.querySelectorAll('input')];
        const toggle=button('全选 User',()=>{
            const check=!boxes.every(b=>b.checked);
            boxes.forEach(b=>b.checked=check);counts();
        });
        function counts(){
            const n=boxes.filter(b=>b.checked).length;
            toggle.disabled=!boxes.length;
            toggle.textContent=n&&n===boxes.length?'取消全选':'全选 User';
            userLabel.textContent='酒馆 User · 已选 '+n+' / '+boxes.length;
            worldLabel.textContent='世界书 · 已选 '+bookList.querySelectorAll('input:checked').length;
        }
        list.onchange=bookList.onchange=counts;
        user.append(userLabel,list);world.append(worldLabel);
        body.append(toggle,user,world);counts();
        if(!boxes.length)list.append(el('p','暂无人设描述，可以直接填写。'));
        const books=field('选择世界书',el('select'));
        world.append(books.parentElement,bookList);
        books.add(new Option('选择世界书',''));
        const linked=c.powerUserSettings?.persona_descriptions?.[id]?.lorebook;
        for(const name of new Set([linked,...(c.getWorldInfoNames?.()||[])].filter(Boolean)))
            books.add(new Option(name+(name===linked?' · 已关联':''),name));
        let rev=0;
        books.onchange=async()=>{
            const ticket=++rev;bookList.replaceChildren();counts();
            if(!books.value)return;
            bookList.textContent='读取中…';
            try{
                const data=await getContext().loadWorldInfo(books.value);
                if(ticket!==rev || !bookList.isConnected)return;
                const entries=Object.values(data?.entries||{}).filter(e=>!e.disable&&e.content?.trim());
                bookList.replaceChildren();
                for(const entry of entries){
                    const row=el('div',null,'extract book-entry'),box=el('input'),fold=el('details');
                    const title=String(entry.comment||entry.content.trim().split('\n')[0]).slice(0,54);
                    box.type='checkbox';box.value=entry.content;box.setAttribute('aria-label',title);
                    fold.append(el('summary',title),el('div',entry.content));
                    row.append(box,fold);bookList.append(row);
                }
                if(!entries.length)bookList.textContent='没有可用条目';
            }catch{if(ticket===rev)bookList.textContent='读取失败，请重选世界书或手动填写。'}
        };
        body.append(button('追加勾选内容',()=>{
            const boxes=Array.from(body.querySelectorAll('.extract input:checked'));
            if(!boxes.length)return notify('请先勾选段落');
            const all=list.querySelector('input:checked')&&!list.querySelector('input:not(:checked)');
            const selected=all?[source,...boxes.filter(b=>bookList.contains(b)).map(b=>b.value)]:boxes.map(b=>b.value);
            const value=[draft.value,...selected].filter(Boolean).join('\n');
            if(value.length>15000)return notify('超过 15000 字，请减少勾选内容');
            draft.value=value;boxes.forEach(b=>b.checked=false);counts();user.open=world.open=false;draft.focus();
        }),button('保存到千梨镜',()=>{
            if(current()!==id||profile(id).description!==base)return notify('人设已变化，请重新打开档案');
            put(id,{...profile(id),description:draft.value});render();notify('档案已保存，酒馆原文未改动');
        }),el('p','留空时简介跟随酒馆。保存的内容会随布景包导出。','hint'));
    }
    let writing=false,routing=false,credential='',credentialFor='';
    function letters(pair){
        showPanel('羁绊 · 见字如晤');
        const options=addresses(settings);
        if(!pair)pair=options.find(b=>b.book===settings.mailBook);
        const c=getContext(),id=pair?.user||active()||current();
        const picker=el('select');picker.setAttribute('aria-label','绑定的纪念册与存档');
        picker.add(new Option('跟随当前聊天',''));
        for(const b of options){
            const who=c.characters?.find(x=>x?.avatar===b.avatar)?.name||b.avatar;
            picker.add(new Option(b.name+' · '+displayName(b.user)+' × '+who+' · '+b.chat,b.book));
        }
        picker.value=pair?.book||'';
        picker.onchange=()=>{settings.mailBook=picker.value;save();letters()};
        if(options.length)body.append(picker);
        const ch=pair?c.characters.find(x=>x?.avatar===pair.avatar):c.characters?.[c.characterId];
        if(!id||!ch?.avatar||(!pair&&c.groupId!=null)){body.append(el('p','请选择 User 和一张角色卡，或从双人纪念册进入。'));return}
        const match=()=>{const ctx=getContext();return ctx.groupId==null&&ctx.characters?.[ctx.characterId]?.avatar===ch.avatar&&active()===id};
        const chat=pair?.chat||(c.characters?.[c.characterId]?.avatar===ch.avatar?chatName(c):ch.chat)||'';
        const route={user:id,avatar:ch.avatar,chat,book:pair?.book||''},key=JSON.stringify([id,ch.avatar,chat]);
        const user=displayName(id),from=ch.name,ui=el('details'),compose=el('details');
        ui.append(el('summary','收信 · 字数与 API'));compose.append(el('summary','写给'+from));
        const list=el('div'),bar=el('div',null,'row');
        const toggle=button('只看信',()=>{picker.hidden=ui.hidden=compose.hidden=!ui.hidden;toggle.textContent=ui.hidden?'显示工具':'只看信'});
        bar.append(toggle);body.append(bar,ui,compose,list);
        function field(parent,name,node){parent.append(el('label',name),node);return node}
        ui.append(el('p',from+' → '+user+' · '+(chat||'角色当前聊天')));
        const mode=field(ui,'发送方式',el('select')),config=el('div');
        mode.add(new Option('酒馆 · 仅插件收信','chat'));mode.add(new Option('自定义 · OpenAI 兼容','custom'));
        mode.value=settings.mailMode||'chat';ui.append(config);
        const endpoint=field(config,'API Base URL',el('input')),model=field(config,'模型',el('input')),secret=field(config,'密钥 · 仅本次页面保存',el('input'));
        secret.type='password';secret.autocomplete='off';endpoint.value=settings.mailBase||'';model.value=settings.mailModel||'';
        if(endpoint.value===credentialFor)secret.value=credential;
        endpoint.oninput=()=>{secret.value=''};
        const topic=field(ui,'信的主题',el('input')),length=field(ui,'大约字数',el('input'));
        length.type='number';length.min=50;length.max=5000;length.value=settings.mailLength||600;topic.value='今夜想对你说的话';
        const original=field(config,'User 人设',el('textarea')),role=field(config,'角色设定',el('textarea'));
        original.value=[...new Set([dataFor(id).description,profile(id).description].filter(Boolean))].join('\n');
        role.value=ch.description||ch.data?.description||'';
        original.after(lorePicker(c,el,button,original,c.powerUserSettings?.persona_descriptions?.[id]?.lorebook));
        role.after(lorePicker(c,el,button,role,ch.data?.extensions?.world,ch));
        const recent=field(config,'附上本档最近的消息',el('select'));
        for(const n of [0,5,10,20])recent.add(new Option(n?n+' 条':'不附聊天',String(n)));
        const prompt=field(ui,'写信要求 · 可直接用默认内容',el('textarea'));prompt.rows=5;
        ui.append(el('small','这是给模型的写信要求，不用复制到酒馆。酒馆模式会另行加载存档上下文，信件只存进插件。'));
        let savedRows=null,loading=false;
        const rows=()=>match()&&chatName(getContext())===chat?getContext().chat||[]:savedRows||[];
        const history=()=>+recent.value?rows().filter(m=>!m.is_system&&!m.is_hidden&&!m.extra?.is_hidden&&!m.extra?.meow).slice(-Number(recent.value)):[];
        recent.onchange=async()=>{
            if(+recent.value&&!(match()&&chatName(getContext())===chat)&&!savedRows){
                loading=true;recent.disabled=true;
                try{
                    const r=await fetch('/api/chats/get',{method:'POST',headers:c.getRequestHeaders(),body:JSON.stringify({avatar_url:ch.avatar,ch_name:ch.name,file_name:chat})});
                    if(!r.ok)throw Error();
                    const data=await r.json();if(!Array.isArray(data))throw Error();
                    savedRows=data.filter(m=>typeof m.mes==='string');
                }catch{recent.value='0';notify('无法读取该存档，没有附上聊天。')}
                finally{loading=false;recent.disabled=false}
            }
            preview();
        };
        function preview(){
            config.hidden=mode.value!=='custom';
            const n=Math.max(50,Math.min(5000,Number(length.value)||600));
            const request='请你以'+from+'的口吻给我（'+user+'）写一封约'+n+'字的信，主题是「'+topic.value+'」。首行写一个有意境的短标题，用《》包住，接下来只写称呼、信件正文和署名。';

            prompt.value=config.hidden?request:letterPrompt(user,{name:from,description:role.value},original.value,history(),topic.value)+'\n'+request;
        }
        for(const n of [mode,topic,length,original,role,recent])n.oninput=preview;
        mode.onchange=preview;preview();
        const ownTitle=field(compose,'信名',el('input')),own=field(compose,'你的信',el('textarea'));own.rows=7;
        function keep(text,out=false,title='',box=key){
            if(!text?.trim())return;
            const row={title:title||mailTitle(text),text:text.trim(),out,date:new Date().toISOString()};
            settings.letters??={};(settings.letters[box]??=[]).unshift(row);save();mailChanged();
        }
        async function send(out){
            const text=(out?own:prompt).value.trim(),custom=mode.value==='custom';
            if(loading)return notify('正在读取聊天存档。');if(writing||!text)return;
            const valid=()=>match()&&chatName(getContext())===chat;
            if(!custom&&!valid()&&!route.book)return notify('请选择绑定存档的纪念册，或跟随当前聊天。');
            let warning='';
            if(!confirm(custom?'将'+(out?'信件与自定义人设':'预览正文')+'发送到 '+endpoint.value+'，可能计费。继续？':(valid()?'使用当前聊天':'临时切换至本册聊天，完成后自动返回')+' · '+user+' × '+from+' · '+chat+'。调用酒馆 API 可能计费。信件不写入聊天，继续？'))return;
            writing=true;picker.disabled=ui.inert=compose.inert=true;
            const box=key;
            try{
                settings.mailMode=mode.value;settings.mailLength=length.value;save();
                let reply;
                if(custom){
                    const url=new URL(endpoint.value.trim());
                    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||!model.value.trim())throw Error('请填写 HTTPS 地址和模型名称');
                    url.pathname=url.pathname.replace(/\/+$/,'').replace(/\/chat\/completions$/,'')+'/chat/completions';
                    credential=secret.value;credentialFor=settings.mailBase=endpoint.value;settings.mailModel=model.value;save();
                    const content=out?letterPrompt(user,{name:from,description:role.value},original.value,history(),'回复我写给你的信')+'\n'+text:text;
                    const r=await fetch(url,{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json',...(credential?{Authorization:'Bearer '+credential}:{})},body:JSON.stringify({model:model.value,messages:[{role:'user',content}]}),signal:AbortSignal.timeout(180000)});
                    if(!r.ok)throw Error('自定义 API 返回 HTTP '+r.status);
                    reply=(await r.json()).choices?.[0]?.message?.content;
                }else{
                    const request=out?'请以角色口吻回复下面这封信，首行用《》起信名，只写回信。\n'+text:text;
                    routing=true;
                    reply=await withLetterChat({route,getContext,active,setPersona,notify:msg=>warning=msg},
                        (ctx,check)=>ctx.eventTypes?.GENERATION_STARTED||ctx.event_types?.GENERATION_STARTED
                            ?nativeLetter(ctx,request,check):quietLetter(ctx,request,check));
                }
                if(typeof reply!=='string'||!reply.trim())throw Error('未取得完整回信，请检查聊天记录或 API。');
                if(out)keep(text,true,ownTitle.value,box);
                keep(reply,false,'',box);
                if(list.isConnected)letters({...route,chat:JSON.parse(box)[2]});
                notify(warning||'来信已收进羁绊');
            }catch(e){notify(warning||e.message||'写信失败')}
            finally{routing=writing=false;picker.disabled=ui.inert=compose.inert=false}
        }
        ui.append(el('small','只收进羁绊，不写入酒馆聊天。'),button('请角色写信',()=>send(false)));
        compose.append(el('small','沿用收信中的发送方式'),button('寄出并等回信',()=>send(true)),button('仅存入信箱',()=>{if(own.value.trim()){keep(own.value,true,ownTitle.value);letters(route)}}));
        const mail=settings.letters?.[key]||[];ui.open=!mail.length;
        for(const [i,item] of mail.entries()){
            const paper=el('details',null,'letter');paper.open=i===0;
            paper.append(el('summary',(item.out?'寄 · ':'来 · ')+(item.title||mailTitle(item.text))),el('p',item.text,'description'),
                button('删除这封信',()=>{if(confirm('删除这封信？')){settings.letters[key]=settings.letters[key].filter(x=>x!==item);save();mailChanged();paper.remove()}}));
            list.append(paper);
        }
    }
    return {archive,letters,isWriting:()=>writing,isRouting:()=>routing};
}
export function mailTitle(text){
    return String(text).trim().match(/^《([^》\n]{1,40})》/)?.[1]||String(text).trim().split(/\n/).find(x=>x.length>6)?.slice(0,14)||'见字如晤';
}
export async function quietLetter(ctx,text,valid=()=>true){
    const event=ctx.eventTypes?.CHAT_COMPLETION_PROMPT_READY||ctx.event_types?.CHAT_COMPLETION_PROMPT_READY;
    const bus=ctx.eventSource;
    if(!event||!bus?.on||!(bus.removeListener||bus.off)||!ctx.generateQuietPrompt||ctx.mainApi&&ctx.mainApi!=='openai')
        throw Error('需要支持静默生成的酒馆聊天补全接口。也可选择自定义 API。');
    if(typeof ctx.isGenerating==='function'?ctx.isGenerating():ctx.isGenerating)throw Error('请等待当前生成结束。');
    const mark='[ql-'+crypto.randomUUID()+']';
    let matched=false;
    function asUser({chat,dryRun}){
        if(dryRun||!Array.isArray(chat))return;
        const index=chat.findIndex(m=>typeof m.content==='string'&&m.content.includes(mark));
        if(index<0)return;
        const msg=chat[index],parts=msg.content.split(mark);
        const replacement=[];
        if(parts[0].trim())replacement.push({...msg,content:parts[0].trimEnd()});
        if(valid()&&parts.length===3){
            replacement.push({role:'user',content:text});matched=true;
        }
        if(parts[2]?.trim())replacement.push({...msg,content:parts[2].trimStart()});
        chat.splice(index,1,...replacement);
    }
    bus.on(event,asUser);
    try{
        const answer=await ctx.generateQuietPrompt({quietPrompt:mark+text+mark,skipWIAN:false,quietToLoud:false});
        if(!valid()||!matched)throw Error('身份变化或酒馆未提供可核对的 User 请求，未收录回信。');
        return answer;
    }finally{(bus.removeListener||bus.off).call(bus,event,asUser)}
}
