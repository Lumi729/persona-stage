export const VERSION='0.4.12';

export async function requestExtension(folder,headers,action,fetcher=fetch,beforeUpdate=async()=>{}){
    if(!/^third-party\/[^/]+$/.test(folder)||!['version','update'].includes(action))
        throw Error('无法识别千梨镜安装目录，请使用酒馆扩展管理。');
    const controller=new AbortController(),signal=controller.signal;
    const timer=setTimeout(()=>controller.abort(),action==='update'?90000:30000);
    async function api(path,options={}){
        const r=await fetcher('/api/extensions/'+path,{headers,signal,...options});
        if(!r.ok)throw Error('酒馆请求失败（HTTP '+r.status+'），请检查网络或扩展管理。');
        return r.json();
    }
    try{
        const entries=await api('discover');
        const matches=Array.isArray(entries)?entries.filter(e=>e.name===folder&&['local','global'].includes(e.type)):[];
        if(matches.length!==1)throw Error('未识别到唯一的千梨镜安装位置，请从扩展管理检查。');
        if(action==='update')await beforeUpdate();
        const data=await api(action,{method:'POST',body:JSON.stringify({extensionName:folder.split('/')[1],global:matches[0].type==='global'})});
        if(typeof data?.isUpToDate!=='boolean')throw Error('酒馆返回了无效版本信息。');
        if(action==='update'){
            if(!data.shortCommitHash||typeof data.shortCommitHash!=='string')throw Error('无法确认更新结果，页面未刷新。');
        }else if(!data.currentBranchName||!data.currentCommitHash){
            throw Error('未找到 Git 分支，请从扩展管理核对安装方式。');
        }
        return data;
    }catch(e){
        if(signal.aborted)throw Error(action==='update'?'更新超时，服务器可能仍在操作，请先检查扩展管理。':'检查超时，稍后可重试。');
        throw e;
    }finally{clearTimeout(timer)}
}

export function setupUpdates({folder,getContext,saveSettings,writing,showPanel,body,el,button,entry,launch}){
    const views=new Set();
    let busy=false,last=0,message='尚未检查',available=false,announced=false;
    function paint(){
        for(const v of views){
            if(!v.wrap.isConnected){views.delete(v);continue}
            v.status.textContent=message;
            v.check.disabled=v.update.disabled=busy;
        }
        for(const target of [entry,launch])target.classList.toggle('qianli-new',available);
    }
    const generating=()=>{const c=getContext();return writing()||(typeof c.isGenerating==='function'?c.isGenerating():c.isGenerating===true)};
    async function run(update=false,force=false){
        if(busy||(!update&&!force&&Date.now()-last<60000))return;
        if(update){
            if(generating()){message='请等聊天回复或写信完成后再更新。';paint();return}
            if(!confirm('仅更新千梨镜当前分支，成功后刷新整个酒馆。请先保存未提交的内容，确认继续？'))return;
        }
        busy=true;last=Date.now();message=update?'正在更新千梨镜…':'正在检查更新…';paint();
        try{
            const data=await requestExtension(folder,getContext().getRequestHeaders(),update?'update':'version',fetch,saveSettings);
            if(update){
                available=false;message='已更新至 '+data.shortCommitHash+'。';
                if(generating()){message+='生成结束后请手动刷新酒馆。';return}
                await saveSettings();
                if(!generating())window.location.reload();
                else message+='生成结束后请手动刷新酒馆。';
                return;
            }
            available=!data.isUpToDate;
            const time=new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
            message=(available?'发现新版本':'已是最新版')+' · '+data.currentBranchName+' · '+String(data.currentCommitHash).slice(0,7)+' · '+time;
            if(available&&!announced){announced=true;globalThis.toastr?.info?.('千梨镜有新版本，点击「更新」查看。')}
        }catch(e){message=e.message||'请求失败，请稍后重试。'}
        finally{busy=false;paint()}
    }
    function mount(parent){
        const wrap=el('div',null,'qianli-update');
        const status=el('p');status.setAttribute('role','status');
        const check=button('检查更新',()=>run(false,true)),update=button('更新千梨镜并刷新酒馆',()=>run(true));
        check.className=update.className='menu_button';
        wrap.append(el('b','扩展更新 · v'+VERSION),status,check,update,el('small','只更新当前分支。请先保存内容，等聊天和生图完成。'));
        parent.append(wrap);views.add({wrap,status,check,update});paint();
    }
    entry.onclick=()=>{showPanel('千梨镜 · 更新');mount(body);run()};
    setTimeout(()=>run(),4000);
    setInterval(()=>run(false,true),1800000);
    return {mount,check:()=>run()};
}
