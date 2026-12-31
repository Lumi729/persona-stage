export async function importPack(file,store,remove){
    if(file.size>48*1024*1024)throw Error('美化包过大');
    const data=JSON.parse(await file.text()),saved={};
    if(!['qianli-theme-1','qianli-theme-2'].includes(data.format))throw Error('请选择千梨镜美化包');
    try{
        for(const key of ['back','decor','frame','jointFrame','plate','music',...(data.format==='qianli-theme-2'?['mirror']:[])]){
            const audio=key==='music',raw=data[key];
            if(typeof raw!=='string'||raw.length>(audio?28:11.2)*1024*1024)throw Error('素材缺失或过大');
            const decoded=atob(raw),bytes=new Uint8Array(decoded.length);
            for(let i=0;i<decoded.length;i++)bytes[i]=decoded.charCodeAt(i);
            const blob=new Blob([bytes],{type:audio?'audio/mpeg':'image/png'});
            if(audio){
                if(!(bytes[0]===255&&(bytes[1]&224)===224)&&String.fromCharCode(...bytes.slice(0,3))!=='ID3')throw Error('音乐文件无效');
            }else{
                if(bytes[0]!==137||String.fromCharCode(...bytes.slice(1,4))!=='PNG')throw Error('图片无效');
                const bitmap=await createImageBitmap(blob);bitmap.close();
            }
            saved[key]=await store(blob);
        }
        return saved;
    }catch(e){await Promise.allSettled(Object.values(saved).map(id=>remove(id)));throw e}
}
