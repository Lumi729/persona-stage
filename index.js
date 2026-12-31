import {importPack} from './theme-pack.mjs?v=0428';
import {createIllustrator} from './illustration.mjs?v=0431';
import {createJournal} from './journal.mjs?v=0428';
import {gallery} from './gallery.mjs?v=0433';
import { setupUpdates } from './updater.mjs?v=0434';
import {createMirror} from './mirror.mjs?v=0429';
import { getContext } from '../../../extensions.js';
import { saveSettings, user_avatar } from '../../../../script.js';
import { THEMES, cleanProfile, styleFor, collectPersonas, parseLrc, lyricAt, parsePackage } from './core.mjs?v=0433';
import { createWardrobe } from './wardrobe.mjs?v=0433';
import { setupMobile } from './mobile.mjs?v=0434';
import { createOnlineMusic } from './online-music.mjs';
const KEY='persona_stage';
function boot(){if(document.getElementById('persona-stage-host'))return;const context=getContext();if(!context.extensionSettings)return console.error('[千梨镜] 酒馆扩展接口不可用');let settings=context.extensionSettings[KEY];if(!settings||typeof settings!=='object')settings=context.extensionSettings[KEY]={};settings.profiles??={};settings.uid??=crypto.randomUUID();const save=()=>getContext().saveSettingsDebounced();save();
const host=document.createElement('div');host.id='persona-stage-host';document.body.append(host);const root=host.attachShadow({mode:'open'});const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href=new URL('./style.css?v=0434',import.meta.url).href;root.append(sheet);const wrap=document.createElement('div');wrap.innerHTML=`

<section class="window hidden" aria-label="千梨镜"><header><button class="grip" aria-label="拖动展示台">⠿</button><strong>千梨镜</strong><div class="tools"><button class="theme-switch">主题</button><button class="update-entry">更新</button><button data-action="edit" title="布景编辑">布景</button><button data-action="expand" title="展开或缩小">⛶</button><button data-action="hide" title="收起">－</button></div></header>
<div class="stage"><div class="backdrop"></div><canvas></canvas><div class="looking"><div class="rim"></div><div class="crest">✧</div><div class="actors"><figure class="actor main"><img alt="当前人设"><figcaption></figcaption></figure><figure class="actor partner hidden"><img alt="同台人设"><figcaption></figcaption></figure></div></div><div class="empty hidden">先在酒馆创建或选择一个 user 人设吧。</div><div class="caption"><h2></h2><p class="quote"></p><p class="lyric"></p></div><div class="stage-top"><label><input class="follow" type="checkbox">跟随当前 user</label><button data-action="reflect" title="镜面与原布景切换">原景</button></div></div>
<nav class="destinations"><button data-action="library">万象</button><button data-action="archive">档案</button><button data-action="wardrobe">衣橱</button><button data-action="letters">羁绊</button><button data-action="info">简介</button></nav><footer><button data-action="play">♫ 播放主题曲</button><span class="playtime"></span><button data-action="cheer">✧ 应援</button><button data-action="motion" title="暂停或恢复动态">动态 开</button></footer><div class="notice" role="status"></div>
<aside class="panel hidden"><div class="panel-head"><h3></h3><button data-action="closePanel" aria-label="关闭面板">✕</button></div><div class="panel-body"></div></aside></section>`;root.append(wrap);const $=s=>root.querySelector(s),$$=s=>[...root.querySelectorAll(s)],win=$('.window'),stage=$('.stage'),panel=$('.panel'),body=$('.panel-body');
let current='',partner='',personas=[],revision=0,urls=[],db=null,dbPromise,lines=[],motion=settings.motion??!matchMedia('(prefers-reduced-motion: reduce)').matches,opened=false,raf=0,energy=0,ac,analyser,bins,pulses=[],lastFrame=0;let audio=new Audio(),audioKind='local';function bindAudio(){audio.preload='metadata';audio.onended=()=>{$('[data-action=play]').textContent='♫ 重新播放';$('.playtime').textContent='演出结束'};audio.ontimeupdate=()=>{$('.lyric').textContent=lyricAt(lines,audio.currentTime);$('.playtime').textContent=`${Math.floor(audio.currentTime/60)}:${String(Math.floor(audio.currentTime%60)).padStart(2,'0')}`};audio.onerror=()=>{notify(audioKind==='online'?'在线歌曲无法播放，链接可能失效或受平台限制，请重新搜索或使用本地文件。':'音乐没能加载，请重新选择素材。');$('[data-action=play]').textContent='♫ 重试播放'};}bindAudio();
const profile=id=>cleanProfile(Object.hasOwn(settings.profiles,id)?settings.profiles[id]:{});function put(id,p){if(!id)return;Object.defineProperty(settings.profiles,id,{value:cleanProfile(p),writable:true,enumerable:true,configurable:true});save()}
function notify(text){$('.notice').textContent=text;clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('.notice').textContent='',5000)}
function active(){return user_avatar||''}function dataFor(id){return personas.find(x=>x.id===id)||{id,name:'未命名人设',description:''}}function displayName(id){return profile(id).name||dataFor(id).name||'未命名人设'}
function loadPersonas(){const c=getContext();personas=collectPersonas(c.powerUserSettings,active(),c.name1);if(settings.follow!==false&&active())current=active();if(!personas.some(p=>p.id===current))current=active()||personas[0]?.id||'';if(!personas.some(p=>p.id===partner)||partner===current)partner='';$('.follow').checked=settings.follow!==false;render()}
function openDB(){if(dbPromise)return dbPromise;dbPromise=new Promise(resolve=>{try{const req=indexedDB.open('persona-stage-'+settings.uid,1);req.onupgradeneeded=()=>req.result.createObjectStore('assets');req.onsuccess=()=>{db=req.result;resolve(db)};req.onerror=()=>resolve(null)}catch{resolve(null)}});return dbPromise}
async function readAsset(id){if(!id)return null;const d=await openDB();if(!d)return null;return new Promise(resolve=>{const q=d.transaction('assets').objectStore('assets').get(id);q.onsuccess=()=>resolve(q.result||null);q.onerror=()=>resolve(null)})}
async function storeAsset(blob){const d=await openDB();if(!d)throw Error('本机存储不可用，无法保存素材');const id=crypto.randomUUID();await new Promise((resolve,reject)=>{const tx=d.transaction('assets','readwrite');tx.objectStore('assets').put(blob,id);tx.oncomplete=resolve;tx.onerror=()=>reject(Error('保存失败，可能是浏览器空间不足'))});return id}
async function deleteAsset(id){if(!id)return;const d=await openDB();if(!d)return;d.transaction('assets','readwrite').objectStore('assets').delete(id)}
let musicKey='',musicRevision=0,audioUrl='';
async function syncMusic(id,p){
 audio.volume=p.volume;
 const kind=p.musicMode==='online'&&p.onlineMusic?'online':'local';
 const key=JSON.stringify([id,kind,kind==='online'?p.onlineMusic.url:p.music]);
 if(key===musicKey)return;
 musicKey=key;const token=++musicRevision;stopAudio();
 if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl=''}
 if(audioKind!==kind){
  if(ac){ac.close().catch(()=>{});ac=null;analyser=null;bins=null}
  audio=new Audio();audioKind=kind;bindAudio();audio.volume=p.volume;
 }
 $('[data-action=play]').disabled=true;
 if(kind==='online'){
  // Use native playback: third-party media may not permit Web Audio CORS.
  audio.preload='none';audio.src=p.onlineMusic.url;
  $('[data-action=play]').disabled=false;
  $('[data-action=play]').title='播放在线主题曲：'+p.onlineMusic.title;
  return;
 }
 const blob=await readAsset(p.music);if(token!==musicRevision)return;
 if(blob){audioUrl=URL.createObjectURL(blob);audio.src=audioUrl}
 $('[data-action=play]').disabled=!blob;
 $('[data-action=play]').title=blob?'播放当前人设的主题曲':'在布景里上传音乐或在线搜歌';
 if(p.music&&!blob)notify('当前设备缺少音乐，可导入完整布景包恢复。');
}
function stopAudio(){audio.pause();audio.removeAttribute('src');audio.load();$('.playtime').textContent='';$('.lyric').textContent='';$('[data-action=play]').textContent='♫ 播放主题曲'}
async function render(){mobile.cancelGesture();museum.refresh();const token=++revision;urls.forEach(URL.revokeObjectURL);urls=[];const p=profile(current),theme=styleFor(p);syncMusic(current,p);for(const key of ['accent','secondary','base'])win.style.setProperty('--'+key,theme[key]);win.style.setProperty('--radius',theme.radius+'px');win.style.setProperty('--type',theme.font==='serif'?'Georgia,"Songti SC",serif':'system-ui,"Microsoft YaHei",sans-serif');win.classList.toggle('light',p.theme==='candy');win.dataset.effect=theme.effect;$('.empty').classList.toggle('hidden',!!current);$('.main').classList.toggle('hidden',!current);$('.partner').classList.toggle('hidden',!partner);$('.actors').classList.toggle('duo',!!partner);$('.caption h2').textContent=current?displayName(current)+(partner?' × '+displayName(partner):''):'';$('.quote').textContent=p.quote;lines=parseLrc(p.musicMode==='online'?p.onlineMusic?.lyrics||'':p.lyrics);
const entries=[[current,'.main'],[partner,'.partner']];for(const [id,selector] of entries){const figure=$(selector);if(!id)continue;const cfg=displayProfile(id);mobile.apply(figure,cfg);figure.style.opacity=cfg.opacity;const img=figure.querySelector('img');figure.classList.add('portrait');img.style.objectFit=cfg.fit;img.alt=displayName(id);figure.querySelector('figcaption').textContent=displayName(id);const avatar='/User%20Avatars/'+encodeURIComponent(id);
img.onerror=()=>{
    if(token!==revision)return;
    const thumb=getContext().getThumbnailUrl?.('persona',id);
    if(thumb && img.getAttribute('src')===avatar && thumb!==avatar){img.src=thumb;return}
    img.onerror=null;img.removeAttribute('src');notify('头像无法读取，可以在布景里添加立绘。')
};
img.src=avatar;
const blob=await readAsset(cfg.image);if(token!==revision)return;if(blob){figure.classList.remove('portrait');const url=URL.createObjectURL(blob);urls.push(url);img.src=url}else if(cfg.image)notify('当前设备缺少立绘，请重新上传或导入对应布景包／衣柜。')}
$('.backdrop').style.backgroundImage='none';const bg=await readAsset(p.background);if(token!==revision)return;if(bg){const url=URL.createObjectURL(bg);urls.push(url);$('.backdrop').style.backgroundImage=`url("${url}")`}if(token!==revision)return;redraw();}
const launch=button(null,show);
launch.id='qianli-floating';
launch.title='千梨镜 · 拖动可换位置';
launch.setAttribute('aria-label','打开千梨镜悬浮窗');
launch.innerHTML='<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><ellipse cx="24" cy="19" rx="12" ry="15"/><ellipse cx="24" cy="19" rx="9" ry="12" fill="#fff9"/><path d="M22 34l-1 8q3 4 6 0l-1-8M18 35q6-4 12 0M18 18l6-7m-5 12 8-10M35 4q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6Z"/></svg>';
document.body.append(launch);
function show(){opened=true;win.classList.remove('hidden');launch.hidden=true;clamp();museum.refresh();startAnimation()}function hide(){online.cleanup();mobile.cancelGesture();opened=false;museum.refresh();win.classList.add('hidden');launch.hidden=false;audio.pause();$('[data-action=play]').textContent='♫ 播放主题曲';cancelAnimationFrame(raf)}
function showPanel(title){panel.dataset.page=title.slice(0,2);online.cleanup();wardrobe.cleanup();$('.panel-head h3').textContent=title;body.replaceChildren();panel.classList.remove('hidden')}
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}function button(text,fn){const b=el('button',text);b.type='button';b.onclick=fn;return b}
function library(){showPanel('万象 · 人设库');body.append(button('编辑当前展示档案',mirror.archive));const search=document.createElement('input');search.placeholder='搜索名字、分组、标签';search.type='search';search.setAttribute('aria-label','搜索人设');body.append(search);const list=el('div',null,'cards');body.append(list);const refresh=()=>{list.replaceChildren();const q=search.value.toLocaleLowerCase();for(const persona of personas){const p=profile(persona.id);if(![displayName(persona.id),p.owner,p.tags].join(' ').toLocaleLowerCase().includes(q))continue;const card=el('div',null,'card');const image=el('img');image.alt='';image.src=getContext().getThumbnailUrl?.('persona',persona.id)||'/User%20Avatars/'+encodeURIComponent(persona.id);image.onerror=()=>image.remove();const details=el('div');details.append(el('strong',displayName(persona.id)),el('small',[p.owner,p.tags,persona.id===active()?'当前 user':''].filter(Boolean).join(' · ')));const row=el('div',null,'row');row.append(button(persona.id===current?'展示中':'展示',()=>{current=persona.id;settings.follow=false;save();$('.follow').checked=false;if(partner===current)partner='';render();refresh()}));if(persona.id!==current)row.append(button(partner===persona.id?'取消同台':'一起展示',()=>{partner=partner===persona.id?'':persona.id;render();refresh()}));details.append(row);card.append(image,details);list.append(card)}if(!list.children.length)list.append(el('p','没有匹配的人设。'))};search.oninput=refresh;refresh();body.append(el('p','这里仅切换展示，不会改变聊天中选用的 user。','hint'))}
function info(){showPanel('人设简介');for(const id of [current,partner].filter(Boolean)){body.append(el('h4',displayName(id)),el('p',profile(id).description||dataFor(id).description||'这个人设还没有描述。','description'))}}
function control(label,type,value,onchange,options={}){const row=el('label',null,'field');row.append(el('span',label));let input;if(type==='select'){input=el('select');for(const [v,t] of options.values){const o=el('option',t);o.value=v;input.append(o)}}else if(type==='textarea')input=el('textarea');else{input=el('input');input.type=type}for(const [k,v]of Object.entries(options))if(k!=='values')input[k]=v;input.value=value;input.onchange=()=>onchange(input.value);if(type==='range')input.oninput=input.onchange;row.append(input);body.append(row);return input}
function edit(){if(!current){notify('先在酒馆选一个 user 人设。');return}showPanel('布景 · '+displayName(current));const id=current;const change=(key,value)=>{const old=profile(id);put(id,key==='lyrics'&&old.musicMode==='online'?{...old,onlineMusic:{...old.onlineMusic,lyrics:value}}:{...old,[key]:value,...(key==='music'?{musicMode:'local'}:{})});render()};control('主题预设','select',profile(id).theme,v=>{put(id,{...profile(id),theme:v,accent:'',secondary:'',base:'',font:'',effect:'',radius:null});render();edit()},{values:Object.entries(THEMES).map(([k,v])=>[k,v.name])});const p=profile(id);const pose=displayProfile(id);control('展示名字（空白跟随酒馆）','text',p.name,v=>change('name',v));control('分组 / 所属','text',p.owner,v=>change('owner',v));control('标签','text',p.tags,v=>change('tags',v));control('代表台词','textarea',p.quote,v=>change('quote',v));control('展示简介（空白跟随酒馆）','textarea',p.description,v=>change('description',v));const style=styleFor(p);for(const [k,label]of [['accent','主色'],['secondary','辅助色'],['base','底色']])control(label,'color',style[k],v=>change(k,v));control('字体','select',style.font,v=>change('font',v),{values:[['sans','简洁无衬线'],['serif','衬线 / 宋体']]});control('边框圆角','range',style.radius,v=>change('radius',Number(v)),{min:0,max:36,step:1});control('舞台特效','select',style.effect,v=>change('effect',v),{values:[['laser','霓虹光束'],['stars','漂浮星光'],['snow','落雪'],['none','关闭']]});control('立绘缩放','range',pose.scale,v=>changePose(id,{scale:Number(v)}),{min:.5,max:2,step:.05});control('立绘左右位置','range',pose.offsetX,v=>changePose(id,{offsetX:Number(v)}),{min:-60,max:60,step:1});control('立绘上下位置','range',pose.offsetY,v=>changePose(id,{offsetY:Number(v)}),{min:-40,max:40,step:1});body.append(button('左右镜像',()=>{changePose(id,{mirror:!displayProfile(id).mirror});edit()}),button('立绘位置复位',()=>{changePose(id,{scale:1,offsetX:0,offsetY:0,mirror:false});edit()}));control('投影不透明度','range',p.opacity,v=>change('opacity',Number(v)),{min:.15,max:1,step:.05});control('图片显示','select',pose.fit,v=>changePose(id,{fit:v}),{values:[['contain','完整显示'],['cover','填满投影位']]});
mobile.controls(body);if(wardrobe.active(id))body.append(el('p','当前展示衣柜穿搭；位置调整会保存到这套穿搭。下方人物立绘是原始立绘，可在衣柜切回。','hint'));body.append(el('h4','本机素材'),el('p','素材存在当前浏览器；换设备或分享给朋友，请导出含素材的布景包。','hint'));
for(const [key,title,accept]of [['image','人物立绘','image/png,image/jpeg,image/webp'],['background','舞台背景','image/png,image/jpeg,image/webp'],['music','主题曲','audio/*']]){const field=el('label',title,'file');const input=el('input');input.type='file';input.accept=accept;input.onchange=async()=>{const file=input.files[0];if(!file)return;const max=key==='music'?20:8;if(file.size>max*1024*1024){notify(`请选 ${max} MB 以内的素材。`);return}if(key!=='music'&&!['image/png','image/jpeg','image/webp'].includes(file.type)){notify('图片请用 PNG、JPG 或 WebP。');return}if(key==='music'&&!file.type.startsWith('audio/')){notify('请选择音频文件。');return}try{if(key!=='music'){const im=await createImageBitmap(file);im.close()}const old=profile(id)[key],asset=await storeAsset(file);change(key,asset);await deleteAsset(old);notify('素材已保存。')}catch(e){notify(e.message)}};field.append(input);body.append(field,button('清除'+title,async()=>{const old=profile(id)[key];change(key,'');await deleteAsset(old);notify('已清除'+title)}))}
body.append(button('在线搜歌 · 网易云 / QQ 音乐',online.show),el('p',p.musicMode==='online'?'当前在线主题曲：'+p.onlineMusic.title+' · '+p.onlineMusic.artist:'当前使用本地音乐；也可以在线搜索。','hint'));control('歌词 LRC（可粘贴时间轴）','textarea',p.musicMode==='online'?p.onlineMusic.lyrics:p.lyrics,v=>change('lyrics',v));const lrc=el('label','导入 LRC 文件','file'),lrcInput=el('input');lrcInput.type='file';lrcInput.accept='.lrc,.txt';lrcInput.onchange=async()=>{const f=lrcInput.files[0];if(f&&f.size<500000){change('lyrics',await f.text());edit();notify('歌词已导入。')}};lrc.append(lrcInput);body.append(lrc);control('主题曲音量','range',p.volume,v=>change('volume',Number(v)),{min:0,max:1,step:.05});
const copyOptions=[['','选择人设…'],...personas.filter(x=>x.id!==id).map(x=>[x.id,displayName(x.id)])];control('复制另一人设的布景','select','',async other=>{if(!other)return;try{const source=profile(other);const next={...source,name:p.name,description:p.description,quote:p.quote,owner:p.owner,tags:p.tags};for(const k of ['image','background','music']){const blob=await readAsset(source[k]);next[k]=blob?await storeAsset(blob):''}put(id,next);render();edit();notify('已复制布景，原人设不受影响。')}catch(e){notify(e.message)}},{values:copyOptions});body.append(button('导出完整布景包',()=>exportPackage(id)),button('导入布景包到此人设',()=>importPackage(id)));}
async function asData(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob)})}
async function exportPackage(id){try{const p=profile(id),assets={};for(const k of ['image','background','music']){const b=await readAsset(p[k]);if(b)assets[k]=await asData(b)}const payload={format:'persona-stage',version:1,profile:{...p,name:p.name||dataFor(id).name,description:p.description||dataFor(id).description,image:'',background:'',music:''},assets};parsePackage(payload);const blob=new Blob([JSON.stringify(payload)],{type:'application/json'});const a=el('a');a.href=URL.createObjectURL(blob);a.download='千梨镜-'+displayName(id).replace(/[\\/:*?"<>|]/g,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);notify(p.musicMode==='online'?'布景包已导出；在线主题曲只保存链接，不包含歌曲文件。':'布景包已导出，包含展示简介和所选素材。')}catch(e){notify(e.message||'导出失败')}}
function importPackage(id){const input=el('input');input.type='file';input.accept='.json';input.onchange=async()=>{const f=input.files[0];if(!f)return;if(f.size>42*1024*1024){notify('文件太大，请控制在 42 MB 以内。');return}const created=[];try{const parsed=parsePackage(JSON.parse(await f.text()));for(const k of ['image','background','music']){parsed.profile[k]='';if(parsed.assets[k]){const b=await (await fetch(parsed.assets[k])).blob();parsed.profile[k]=await storeAsset(b);created.push(parsed.profile[k])}}const old=profile(id);put(id,parsed.profile);for(const k of ['image','background','music'])await deleteAsset(old[k]);render();edit();notify('已导入，仅更新展示台布景。')}catch(e){for(const asset of created)await deleteAsset(asset);notify(e.message||'导入失败')}};input.click()}
async function toggleMusic(){if(!audio.src)return;try{if(audio.error)audio.load();if(!audio.paused){audio.pause();$('[data-action=play]').textContent='♫ 播放主题曲';return}if(audioKind==='online'){await audio.play();$('[data-action=play]').textContent='Ⅱ 暂停';return}if(!ac){ac=new(window.AudioContext||window.webkitAudioContext)();analyser=ac.createAnalyser();analyser.fftSize=128;const source=ac.createMediaElementSource(audio);source.connect(analyser);analyser.connect(ac.destination);bins=new Uint8Array(analyser.frequencyBinCount)}await ac.resume();await audio.play();$('[data-action=play]').textContent='Ⅱ 暂停'}catch{notify(audioKind==='online'?'在线链接无法播放或需要平台授权，可重新搜索或改用本地音乐。':'无法播放这段音频，请试试 MP3。')}}
$('.follow').onchange=e=>{settings.follow=e.target.checked;save();loadPersonas()};root.addEventListener('click',e=>{const action=e.target.closest('[data-action]')?.dataset.action;if(!action)return;({library,archive:mirror.archive,letters:mirror.letters,reflect:()=>{settings.plain=!settings.plain;save();syncFrame()},edit,wardrobe:wardrobe.show,info,play:toggleMusic,closePanel:()=>{online.cleanup();wardrobe.cleanup();panel.classList.add('hidden')},hide,expand:()=>{win.classList.toggle('expanded');clamp()},cheer:()=>{pulses.push(performance.now());redraw();if(pulses.length>8)pulses.shift();notify('✧ 星光送达 '+displayName(current))},motion:()=>{motion=!motion;$('[data-action=motion]').textContent='动态 '+(motion?'开':'关');win.classList.toggle('still',!motion);$('[data-action=motion]').setAttribute('aria-pressed',String(motion));settings.motion=motion;save();redraw()}}[action])?.()});
function clamp(){if(win.classList.contains('expanded'))return;const pos=settings.position||{x:innerWidth-win.offsetWidth-12,y:16};const x=Math.max(0,Math.min(pos.x,innerWidth-Math.min(win.offsetWidth,innerWidth))),y=Math.max(0,Math.min(pos.y,innerHeight-win.offsetHeight));win.style.left=x+'px';win.style.top=y+'px'}let drag=null;$('.grip').onpointerdown=e=>{if(win.classList.contains('expanded'))return;drag={x:e.clientX,y:e.clientY,left:win.offsetLeft,top:win.offsetTop};e.currentTarget.setPointerCapture(e.pointerId)};$('.grip').onpointermove=e=>{if(!drag)return;settings.position={x:drag.left+e.clientX-drag.x,y:drag.top+e.clientY-drag.y};clamp()};$('.grip').onpointerup=$('.grip').onpointercancel=()=>{if(drag){drag=null;save()}};addEventListener('resize',clamp);root.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!panel.classList.contains('hidden')){online.cleanup();wardrobe.cleanup();panel.classList.add('hidden')}else hide()}});
const canvas=$('canvas'),ctx=canvas.getContext('2d');new ResizeObserver(redraw).observe(stage);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelAnimationFrame(raf);else redraw()});function redraw(){if(opened)startAnimation()}function startAnimation(){cancelAnimationFrame(raf);if(opened&&!document.hidden)raf=requestAnimationFrame(draw)}function draw(ms){raf=0;if(document.hidden||!opened)return;if(motion){raf=requestAnimationFrame(draw);if(ms-lastFrame<33)return;}lastFrame=ms;const w=stage.clientWidth,h=stage.clientHeight,dpr=Math.min(devicePixelRatio||1,1.5);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);const t=motion?ms/1000:0,style=settings.wholeTheme?{...styleFor(profile(current)),effect:'stars'}:styleFor(profile(current));if(analyser&&!audio.paused&&motion){analyser.getByteFrequencyData(bins);energy=bins.slice(0,20).reduce((a,b)=>a+b,0)/5100}else energy=0;if(!win.classList.contains('plain')){
    if(!motion)return;
    for(let i=0;i<32;i++){
        const x=((i*47)%101)/101*w+Math.sin(t+i)*7;
        const y=h-((i*53+t*(13+i%8)+energy*5)%h);
        const r=2+2*Math.sin(t*2+i)+energy*6;
        ctx.fillStyle=i%3?'#fff':style.accent;
        ctx.globalAlpha=.58+.36*Math.cos(t*2+i);
        ctx.beginPath();ctx.moveTo(x,y-r*1.8);
        for(const [dx,dy] of [[.23,-.25],[1,0],[.23,.25],[0,1.8],[-.23,.25],[-1,0],[-.23,-.25]])ctx.lineTo(x+dx*r,y+dy*r);
        ctx.fill();
    }
    ctx.globalAlpha=1;
    if(!pulses.some(stamp=>ms-stamp<2000))return;
    }else{
    if(style.effect==='none')return;ctx.globalAlpha=.3;ctx.strokeStyle=style.secondary;ctx.lineWidth=1;for(let i=0;i<5;i++){ctx.beginPath();ctx.ellipse(w/2,h*.82,w*(.2+i*.075),h*(.025+i*.02),0,0,Math.PI*2);ctx.stroke()}if(style.effect==='laser'){for(let i=0;i<8;i++){ctx.strokeStyle=i%2?style.accent:style.secondary;ctx.globalAlpha=.14+energy*.25;ctx.beginPath();ctx.moveTo(w*(i/7),h*.85);ctx.lineTo(w*(.5+Math.sin(t*.3+i)*.7),0);ctx.stroke()}for(let i=0;i<70;i++){ctx.globalAlpha=.4;ctx.fillStyle=i%2?style.accent:style.secondary;ctx.fillRect((i*67%997)/997*w,h*(.91+(i%4)*.015),2,5+energy*4)}}else{for(let i=0;i<45;i++){ctx.globalAlpha=.15+(i%5)*.12;ctx.fillStyle=i%2?style.accent:style.secondary;const x=(i*73%997)/997*w+Math.sin(t*.2+i)*8,y=((i*53%991)/991*h+t*(style.effect==='snow'?12:2))%h;ctx.beginPath();ctx.arc(x,y,style.effect==='snow'?1.6:1,0,Math.PI*2);ctx.fill()}}}for(const stamp of motion?pulses:[]){const a=(ms-stamp)/1000;if(a>2)continue;ctx.globalAlpha=(1-a/2)*.7;ctx.strokeStyle=style.accent;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(w/2,h*.8,a*w*.5,a*h*.15,0,0,Math.PI*2);ctx.stroke()}ctx.globalAlpha=1}
const mirror=createMirror({setPersona:async(user,options)=>(await import('../../../personas.js')).setUserAvatar(user,options),mailChanged:()=>museum.mailChanged(),getContext,current:()=>current,active,settings,save,profile,put,dataFor,displayName,showPanel,body,el,button,notify,render});
function syncFrame(){
    win.classList.toggle('plain',!settings.wholeTheme&&!!settings.plain);
    $('[data-action=reflect]').textContent=settings.plain?'入镜':'原景';
}
syncFrame();
const wardrobe=createWardrobe({getContext,activeUser:active,displayName,profile,dataFor,settings,save,current:()=>current,showPanel,body,el,button,notify,render,readAsset,storeAsset,deleteAsset});
const online=createOnlineMusic({settings,save,current:()=>current,profile,put,render,showPanel,body,el,button,notify,pauseMain:()=>{audio.pause();$('[data-action=play]').textContent='♫ 播放主题曲'}});
function displayProfile(id){const p=profile(id),o=wardrobe.active(id);return o?{...p,image:o.image||p.image,scale:o.scale,offsetX:o.offsetX,offsetY:o.offsetY,mirror:o.mirror,fit:o.fit}:p}
function poseOnly(p){return {scale:p.scale,offsetX:p.offsetX,offsetY:p.offsetY,mirror:p.mirror,fit:p.fit}}
function changePose(id,values){const p={...displayProfile(id),...values};if(wardrobe.active(id))wardrobe.updatePose(id,poseOnly(p));else put(id,{...profile(id),...poseOnly(p)});render()}
const gestureDrafts=new WeakMap();
const mobile=setupMobile({root,launch,settings,save,show,el,button,notify,getPose:figure=>gestureDrafts.get(figure)?.pose||displayProfile(figure.classList.contains('partner')?partner:current),putPose:(figure,p,commit)=>{const draft=gestureDrafts.get(figure),id=draft?.id||(figure.classList.contains('partner')?partner:current),outfitId=draft?draft.outfitId:wardrobe.active(id)?.id;if(!id)return;if(commit){gestureDrafts.delete(figure);if(outfitId)wardrobe.updatePose(id,poseOnly(p),outfitId);else put(id,{...profile(id),...poseOnly(p)})}else gestureDrafts.set(figure,{id,outfitId,pose:p})}});
const journal=createJournal({getContext,active,settings,save,notify,changed:key=>museum.recorded(key)});
const illustrator=createIllustrator({getContext,active,profile,settings,save,storeAsset,deleteAsset,notify});
const museum=gallery({illustrator,journal,stage,win,storeAsset,deleteAsset,pauseTheme:()=>{audio.pause();$('[data-action=play]').textContent='♫ 播放主题曲'},el,button,settings,save,entries:()=>personas,current:()=>current,name:displayName,profile:displayProfile,readAsset,visible:()=>opened,notify,
    getContext,write:pair=>mirror.letters(pair),
    characters:()=>getContext().characters||[],charThumb:file=>getContext().getThumbnailUrl?.('avatar',file),
    thumbnail:id=>getContext().getThumbnailUrl?.('persona',id),
    select:(id,other)=>{
        if(id!==current){current=id;settings.follow=false;$('.follow').checked=false;save()}
        partner=other||'';render();
    }
});
function refreshed(){if(mirror.isRouting())return;wardrobe.cleanup();online.cleanup();loadPersonas();if(!panel.classList.contains('hidden'))panel.classList.add('hidden')}for(const key of ['PERSONA_CHANGED','PERSONA_UPDATED','PERSONA_RENAMED','PERSONA_CREATED','PERSONA_DELETED','CHAT_CHANGED']){const ev=context.eventTypes?.[key];if(ev)context.eventSource.on(ev,refreshed)}if(context.eventTypes?.SETTINGS_UPDATED)context.eventSource.on(context.eventTypes.SETTINGS_UPDATED,()=>{const p=collectPersonas(getContext().powerUserSettings,active(),getContext().name1);if(JSON.stringify(p)!==JSON.stringify(personas))refreshed()});
const themePicker=el('input'),themeButton=$('.theme-switch');
themePicker.type='file';themePicker.accept='.json,application/json';themePicker.style.display='none';win.append(themePicker);
let skinUrls=[],skinVersion=0;
async function skinView(){
 const revision=++skinVersion,pack=settings.wholeTheme;
 const keys=['back','decor','plate','mirror'];
 const blobs=await Promise.all(keys.map(k=>pack?.[k]?readAsset(pack[k]).catch(()=>null):null));
 if(revision!==skinVersion)return;
 skinUrls.forEach(url=>URL.revokeObjectURL(url));skinUrls=[];
 keys.forEach((key,i)=>{
  const prop='--ql-'+key;win.style.removeProperty(prop);
  if(!blobs[i])return;
  const url=URL.createObjectURL(blobs[i]);skinUrls.push(url);win.style.setProperty(prop,'url("'+url+'")');
 });
 win.classList.toggle('ocean',!!pack);
 win.classList.toggle('shell-mirror',!!blobs[3]);syncFrame();
}
settings.themeShelf??=[];
if(settings.wholeTheme&&!settings.themeShelf.some(v=>v.pack.back===settings.wholeTheme.back)){
 settings.themeShelf.push({name:'已导入主题',pack:settings.wholeTheme});save();
}
async function switchSkin(file,chosen=null){
 if(themeButton.disabled)return;
 themeButton.disabled=true;body.inert=true;notify('正在应用主题…');
 try{
  const next=file?await importPack(file,storeAsset,deleteAsset):chosen;
  if(file)settings.themeShelf.push({name:file.name.replace(/\.json$/i,''),pack:next});

  settings.wholeTheme=next;save();museum.stopMusic();
  await skinView();await render();
  panel.classList.add('hidden');
  
  notify(next?'整套主题已应用':'已恢复原有外观');
 }catch{notify('主题未能加载，请检查美化包与本机存储。')}
 finally{themeButton.disabled=false;body.inert=false}
}
themePicker.onchange=()=>{const file=themePicker.files?.[0];themePicker.value='';if(file)switchSkin(file)};
themeButton.onclick=()=>{
 showPanel('千梨镜 · 主题');
 body.append(button('导入整套主题',()=>themePicker.click()),el('p','选择千梨镜主题 JSON，一次应用到首页、各面板和所有展厅。','hint'));
 for(const item of settings.themeShelf){
  const box=el('div',null,'theme-tile'),image=el('img'),title=el('strong',item.name);
  image.alt=item.name;
  const current=item.pack.back===settings.wholeTheme?.back;
  const use=button(current?'使用中':'应用',()=>switchSkin(null,item.pack));use.disabled=current;
  box.append(image,title,use);body.append(box);
  readAsset(item.pack.back).then(b=>{if(b&&image.isConnected){const url=URL.createObjectURL(b);image.onload=image.onerror=()=>URL.revokeObjectURL(url);image.src=url}});
  if(!current)box.append(button('删除',()=>{if(!confirm('删除主题「'+item.name+'」？'))return;
    settings.themeShelf=settings.themeShelf.filter(t=>t!==item);save();box.remove();
    for(const asset of Object.values(item.pack))deleteAsset(asset).catch(()=>{});
  }));
 }
 if(settings.wholeTheme)body.append(button('恢复默认',()=>switchSkin(null)));
};
skinView();

loadPersonas();win.classList.toggle('still',!motion);$('[data-action=motion]').setAttribute('aria-pressed',String(motion));$('[data-action=motion]').textContent='动态 '+(motion?'开':'关');
const updates=setupUpdates({
    folder:decodeURIComponent(new URL('.',import.meta.url).pathname.split('/').filter(Boolean).slice(-2).join('/')),
    getContext,saveSettings,writing:()=>illustrator.busy()||journal.busy()||mirror.isWriting()||wardrobe.fittingOpen(),showPanel,body,el,button,entry:$('.update-entry'),launch,
});
function mountWand(){
    const menu=document.getElementById('extensionsMenu');
    if(!menu||menu.querySelector('#qianli-wand'))return;
    const item=el('div');
    item.tabIndex=0;item.setAttribute('role','button');item.onclick=show;
    item.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();item.click()}};
    item.id='qianli-wand';
    item.className='list-group-item flex-container flexGap5 interactable';
    item.append(el('i',null,'fa-solid fa-gem'),el('span','千梨镜'));
    menu.append(item);
}
mountWand();
// 酒馆可能在扩展启动之后才插入或重建魔法棒菜单。
new MutationObserver(mountWand).observe(document.body,{childList:true});
const mount=document.querySelector('#extensions_settings2')||document.querySelector('#extensions_settings');
if(mount){
    const entry=el('div');
    entry.id='persona-stage-settings';
    const b=button(null,show);
    b.id='persona-stage-open';
    b.className='menu_button menu_button_icon';
    b.title='打开千梨镜';
    const icon=el('span','✧','persona-stage-entry-icon');
    icon.setAttribute('aria-hidden','true');
    b.append(icon,el('span','打开千梨镜','persona-stage-entry-label'));
    const restore=button('恢复悬浮入口',()=>{
        settings.launcherHidden=false;
        delete settings.launcherPosition;
        save();mobile.resetLauncher();hide();
    });
    restore.className='menu_button';
    entry.className='extension-settings';
    const drawer=el('div',null,'inline-drawer');
    const heading=el('div',null,'inline-drawer-toggle inline-drawer-header');
    heading.append(el('b','千梨镜'),el('div',null,'inline-drawer-icon fa-solid fa-circle-chevron-down'));
    const content=el('div',null,'inline-drawer-content');
    const actions=el('div',null,'qianli-actions');
    actions.append(b,restore);content.append(actions);
    const pauseAll=button('关闭全部纪念册自动续记',()=>{
        const keys=Object.keys(settings.journalChats||{}).filter(k=>settings.journalChats[k].auto);
        if(keys.length&&!confirm('关闭 '+keys.length+' 条聊天的自动续记？已发出的请求仍可能计费，已有纪念册内容会保留。'))return;
        keys.forEach(journal.disable);
        pauseAll.textContent='已关闭全部自动续记';
    });
    pauseAll.className='menu_button';pauseAll.style.width='100%';content.append(pauseAll);
    heading.addEventListener('click',()=>{pauseAll.textContent='关闭全部纪念册自动续记'});
    drawer.append(heading,content);entry.append(drawer);
    mount.append(entry);
    updates.mount(content);heading.addEventListener("click",updates.check);
}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
