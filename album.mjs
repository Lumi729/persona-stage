import {daysTogether,localDay,promptFor,moodOf} from './journal.mjs?v=0414';
import {isChar,pairKey} from './rooms.mjs?v=0411';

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
export async function setHallPhoto({room,members,itemId,asset,settings,save,readAsset,storeAsset,deleteAsset,valid}){
    if(!room?.duo||members?.length!==2)throw Error('请在双人展厅里设置合照。');
    const key=pairKey(members),previous=room.pairs?.[key];
    const records=()=>settings.pairAlbums?.[key]||[];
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

export function createAlbum({hall,settings,save,el,button,name,notify,readAsset,storeAsset,deleteAsset,write,journal,illustrator,cover,done}){
    const album=el('section',null,'keepsake'),title=el('strong'),tabs=el('div',null,'book-tabs'),page=el('div',null,'book-page');
    const header=el('div',null,'book-heading');
    header.append(title,button('回展厅',()=>{close();done()}));
    album.hidden=true;album.append(header,tabs,page);hall.append(album);
    let members=[],key='',tab=0,scene={},version=0,urls=[],index=0;
    const data=()=>settings.pairAlbums?.[key]||[];
    function clear(){
        version++;urls.forEach(url=>URL.revokeObjectURL(url));urls=[];
        page.replaceChildren();page.scrollTop=0;
    }
    function close(){
        clear();album.hidden=true;key='';members=[];scene={};
        for(const child of hall.children)if(child!==album)child.inert=false;
    }
    function open(pair,cfg){
        if(pair?.length!==2)return;
        members=[...pair];key=pairKey(pair);scene=cfg;index=0;
        title.textContent=members.map(name).join(' × ');
        for(const child of hall.children)if(child!==album)child.inert=true;
        album.hidden=false;show(0);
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
            try{await cover([...members],item.id,asset)}
            catch(e){notify(e.message||'未能保存合照，请检查本机存储空间。')}
            finally{use.disabled=false;if(removeButton)removeButton.disabled=false;use.textContent='设为本厅合照'}
        });
        use.className='set-hall-cover';
        return use;
    }
    function memoryArt(item,card){
        const host=el('div',null,'moment-art'),images=el('div'),tools=el('div');
        host.append(images,tools);card.append(host);
        function display(){
            images.replaceChildren();
            for(const asset of item.illustrations||[]){
                const mat=el('div',null,'book-print');
                const removeImage=button('移除这幅插画',()=>{
                    if(!confirm('删除这幅插画？回忆文字会保留。'))return;
                    item.illustrations=item.illustrations.filter(x=>x!==asset);save();
                    deleteAsset(asset).catch(()=>notify('图片清理失败。'));mat.remove();
                });
                picture(asset,mat);if(cover)mat.append(coverButton(item,asset,removeImage));mat.append(removeImage);images.append(mat);
            }
        }
        display();
        const pair=correspondents(members);
        if(!illustrator||!pair)return;
        const launch=button('✧ 双人纪念插画',()=>{
            try{
                const task=illustrator.preview(pair,key,item);
                const details=el('div',null,'moment-draft'),user=el('textarea'),char=el('textarea');
                const status=info('副 API · '+task.model+' ｜ '+task.channel+'。这里只发送下方人设、标题、情绪和这段回忆，不附整段聊天。');
                user.value=task.cast.userText;char.value=task.cast.charText;
                user.rows=char.rows=4;user.placeholder=char.placeholder='没有读到人设，请补充外貌或设定';
                const cancel=button('收起',()=>tools.replaceChildren(launch));
                const stop=button('停止',()=>{illustrator.stop();stop.disabled=true});
                const send=button('生成并存入这段回忆',async()=>{
                    if(illustrator.busy())return notify('上一幅插画还在生成。');
                    send.disabled=cancel.disabled=user.disabled=char.disabled=true;stop.disabled=false;stop.hidden=false;
                    try{
                        const success=await task.draw(user.value,char.value,msg=>status.textContent=msg);
                        if(success&&host.isConnected){display();tools.replaceChildren(launch)}
                    }catch(e){
                        const msg=e.name==='AbortError'?'生成已停止，已发送的请求仍可能计费。':e.message||'插画生成失败';
                        status.textContent=msg;if(!host.isConnected)notify(msg);
                    }finally{send.disabled=cancel.disabled=user.disabled=char.disabled=false;stop.hidden=true}
                });
                stop.hidden=true;
                details.append(status,field('User · '+task.cast.user,user),field('Char · '+task.cast.character,char),send,cancel,stop);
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
        for(const box of mailboxes(members,settings.letters))for(const item of box.mail)records.push({...item,type:'mail',chat:box.chat});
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
    function scan(){
        const target=journal.identity(),albumKey=key,token=version;
        page.append(button('‹ 返回时间轴',()=>show(3)),info('只处理当前单聊的可见消息正文。发送到酒馆当前 API，可能消耗额度。AI 摘要可在时间轴修订或删除。'));
        const pair=correspondents(members);
        for(const [k,cfg] of Object.entries(settings.journalChats||{})){
            if(!cfg.auto)continue;
            const [u,a,chat]=JSON.parse(k);if(u!==pair?.user||a!==pair?.avatar)continue;
            page.append(button('关闭续记 · '+chat,()=>{journal.disable(k);show(4)}));
        }
        if(!target||target.album!==key){
            page.append(info('请先在酒馆选用这对的 User，并打开对应角色的单人聊天。'));return;
        }
        const total=journal.size();
        page.append(el('h4',target.chat+' · 共 '+total+' 条'));
        if(!journal.state(target.key)?.auto){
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
                try{job=journal.plan(albumKey,+from.value-1,+to.value)}catch(e){return notify(e.message)}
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
        };
        page.append(file,upload,info('可多选 · PNG / JPG / WebP，每张 8 MB 以内。图片只保存在本机浏览器。'));
        const records=data().filter(x=>x.type==='photo');
        if(scene.photo&&!records.some(x=>x.asset===scene.sourceIllustration))records.push({asset:scene.photo,cover:true});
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
            page.append(button('去羁绊收信',()=>write(pair)),info('按聊天分组显示这两人的羁绊来信。原信删除后，这里也会同步移除。'));
            const boxes=mailboxes(members,settings.letters);
            if(!boxes.length)page.append(info('还没有收到这位角色的来信。'));
            for(const box of boxes){
                const group=el('details');group.append(el('summary',(box.chat||'默认聊天')+' · '+box.mail.length+' 封'));
                for(const letter of box.mail)group.append(paper(letter,new Date(letter.date).toLocaleString()));
                page.append(group);
            }
        }else page.append(info('羁绊仅支持 User × Char。这一对可以互写私信。'));
        const from=el('select'),text=el('textarea');text.rows=4;text.maxLength=15000;text.placeholder='见字如晤……';
        for(const id of members){const option=el('option',name(id));option.value=id;from.append(option)}
        page.append(field('手写信 · 写信人',from),text,button('收进纪念册',()=>{
            if(!text.value.trim())return notify('先写下想说的话吧。');
            add(key,[{type:'letter',id:crypto.randomUUID(),from:from.value,date:new Date().toISOString(),text:text.value.trim()}]);show(2);
        }));
        for(const item of data().filter(x=>x.type==='letter'))page.append(paper(item,name(item.from)+' · '+new Date(item.date).toLocaleString(),true));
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
