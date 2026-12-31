export const chatName=c=>c.chatId||c.getCurrentChatId?.()||'';
export function lorePicker(c,el,button,target,linked,card){
    const fold=el('details'),select=el('select'),list=el('div'),filter=el('input'),state=el('small');
    fold.append(el('summary','扫描并追加世界书'),select,filter,list,state);
    filter.placeholder='搜索条目或人名';select.add(new Option('选择世界书',''));
    const embedded=card?.data?.character_book?.entries;
    if(embedded?.length)select.add(new Option('角色内置世界书','@embedded'));
    for(const n of new Set([linked,...(c.getWorldInfoNames?.()||[])].filter(Boolean)))select.add(new Option(n,n));
    let rev=0;
    filter.oninput=()=>{for(const row of list.children)row.hidden=!row.textContent.toLowerCase().includes(filter.value.toLowerCase())};
    select.onchange=async()=>{
        const n=select.value,t=++rev;list.replaceChildren();state.textContent='';if(!n)return;
        try{
            const entries=n==='@embedded'?embedded:Object.values((await c.loadWorldInfo(n)).entries||{});
            if(t!==rev)return;
            for(const entry of entries){
                if(entry.disable||entry.enabled===false||!entry.content?.trim())continue;
                const row=el('label'),box=el('input');box.type='checkbox';box.value=entry.content;
                row.append(box,el('span',(entry.comment||'')+' '+entry.content));list.append(row);
            }
            filter.oninput();state.textContent=list.children.length+' 条可选';
        }catch{state.textContent='世界书读取失败'}
    };
    list.className='ql-lore';
    fold.append(button('追加选中内容',()=>{
        const values=[...list.querySelectorAll('input:checked')].map(box=>box.value);
        if(!values.length)return;
        target.value=[target.value,...values].filter(Boolean).join('\n\n');
        target.dispatchEvent(new Event('input',{bubbles:true}));fold.open=false;
    }));
    return fold;
}
