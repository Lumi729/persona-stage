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
export function createMirror({mailChanged=()=>{},getContext,current,active,settings,save,profile,put,dataFor,displayName,showPanel,body,el,button,notify,render}) {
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
    let writing=false;
    function letters(pair){
        showPanel('羁绊 · 见字如晤');
        const id=pair?.user||current(),c=getContext(),key=mailboxKey(id,c);
        if(!key||id!==active()||(pair&&c.characters[c.characterId].avatar!==pair.avatar)){
            body.append(el('p','请打开单人角色聊天，并跟随当前 User，避免不同身份串信。'));return;
        }
        const ch=c.characters[c.characterId];
        body.append(el('h4',ch.name+' → '+displayName(id)));
        const topic=field('想收到怎样的信？',el('input'));topic.value='今夜想对你说的话';
        const count=field('附上最近几条非系统消息',el('select'));
        for(const n of [0,5,10,20])count.add(new Option(n?String(n):'不附聊天',String(n)));
        const include=field('附上展示档案或 User 原文',el('input'));include.type='checkbox';
        const preview=field('发给酒馆当前 API 的正文 · 可删改',el('textarea'));preview.rows=7;
        const valid=()=>(!!pair||current()===id)&&active()===id&&mailboxKey(id,getContext())===key;
        function refresh(){
            if(!valid()){preview.value='';return notify('聊天已切换，请重新打开信箱')}
            const history=+count.value?(getContext().chat||[]).filter(m=>!m.is_system).slice(-Number(count.value)):[];
            preview.value=letterPrompt(displayName(id),ch,include.checked?(profile(id).description||dataFor(id).description):'',history,topic.value);
        }
        topic.oninput=count.onchange=include.onchange=refresh;refresh();
        const send=button('调用当前 API 写信',async()=>{
            if(writing)return notify('上一封信仍在书写中');
            if(!valid()||!preview.value.trim())return notify('请检查当前聊天和正文');
            const api=getContext();
            if(typeof api.generateRaw!=='function')return notify('该版本酒馆缺少 generateRaw');
            if(!confirm('将预览正文发给酒馆当前模型，可能消耗额度。继续吗？'))return;
            writing=true;send.disabled=true;send.textContent='正在落笔…';
            try{
                const response=await api.generateRaw({prompt:preview.value});
                if(!valid())return notify('聊天已切换，本次来信未保存');
                if(typeof response!=='string'||!response.trim())throw Error();
                settings.letters??={};
                (settings.letters[key]??=[]).unshift({date:new Date().toISOString(),text:response.trim()});
                save();mailChanged();if(send.isConnected)letters(pair);notify('收到一封新信');
            }catch{notify('来信未生成，请检查酒馆 API 连接和上下文长度。')}
            finally{writing=false;send.disabled=false;send.textContent='调用当前 API 写信'}
        });
        body.append(send,el('p','修改上方选项会重建预览。信件保存在酒馆扩展设置，不发送到聊天。','hint'));
        for(const item of settings.letters?.[key]||[]){
            const paper=el('details',null,'letter');
            paper.append(el('summary','✉　'+new Date(item.date).toLocaleString()),el('p',item.text,'description'),
                button('删除这封信',()=>{if(confirm('删除这封信？')){settings.letters[key]=settings.letters[key].filter(x=>x!==item);save();mailChanged();paper.remove()}}));
            body.append(paper);
        }
    }
    return {archive,letters,isWriting:()=>writing};
}
