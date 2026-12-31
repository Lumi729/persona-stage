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
export function createAlbum({hall,settings,save,el,button,name,notify,readAsset,storeAsset,deleteAsset,write,done}){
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
        if(!confirm(item.asset?'从纪念册删除这张照片和题记？':'从纪念册删除这条记录？'))return;
        persist(key,data().filter(x=>x.id!==item.id));
        if(item.asset)deleteAsset(item.asset).catch(()=>notify('记录已删除，本机图片清理失败。'));
        show(tab);
    }
    function show(n){
        clear();tab=n;
        [...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)));
        if(n===0)photos();else if(n===1)dates();else letters();
    }
    for(const [i,label] of ['相册','纪念日','书信'].entries())tabs.append(button(label,()=>show(i)));
    async function picture(asset,container){
        const token=version,placeholder=info('正在翻开照片…');container.append(placeholder);
        const blob=await readAsset(asset).catch(()=>null);
        if(token!==version)return;
        if(!blob){placeholder.textContent='当前浏览器里没有这张照片。';return}
        const img=el('img');img.alt='纪念照片';img.src=URL.createObjectURL(blob);urls.push(img.src);
        img.onerror=()=>img.replaceWith(info('图片无法显示。'));placeholder.replaceWith(img);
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
        if(scene.photo)records.push({asset:scene.photo,cover:true});
        if(!records.length){page.append(info('把你们的第一张照片放在这里吧。'));return}
        index=Math.min(index,records.length-1);
        const item=records[index],mat=el('div',null,'book-print'),nav=el('div',null,'book-nav');
        const turn=step=>{index=(index+step+records.length)%records.length;show(0)};
        nav.append(button('上一张',()=>turn(-1)),el('span',(index+1)+' / '+records.length),button('下一张',()=>turn(1)));
        if(records.length>1)page.append(nav);
        page.append(mat);picture(item.asset,mat);
        if(item.cover){page.append(info('本厅双人合照 · 在展厅里更换'));return}
        const date=dateInput(item.date),caption=el('textarea');caption.rows=2;caption.maxLength=500;caption.value=item.text;
        caption.placeholder='那天，我们……';
        date.onchange=()=>{item.date=date.value;save()};caption.oninput=()=>{item.text=caption.value;save()};
        page.append(field('拍摄日期',date),field('照片题记 · 自动保存',caption),button('删除照片',()=>remove(item)));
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
    return {open,close,isOpen:()=>!album.hidden,changed:()=>{if(!album.hidden&&tab===2){
        const draft=page.querySelector('textarea'),from=page.querySelector('select');
        const value=draft?.value,author=from?.value;show(2);
        if(value)page.querySelector('textarea').value=value;
        if(author)page.querySelector('select').value=author;
    }}};
}
