import { cleanOnlineMusic } from './music-core.mjs';
export const THEMES = {
 neon: {name:'霓虹现场',accent:'#ff65cb',secondary:'#74e9ff',base:'#090817',effect:'laser',radius:18,font:'sans'},
 paper: {name:'黑白线框',accent:'#eeeeee',secondary:'#969696',base:'#171717',effect:'none',radius:0,font:'sans'},
 candy: {name:'粉白星绘',accent:'#e74e9e',secondary:'#78c6d4',base:'#fff0f7',effect:'stars',radius:28,font:'sans'},
 gothic: {name:'月下剧院',accent:'#d390ab',secondary:'#c6b592',base:'#190e19',effect:'stars',radius:3,font:'serif'},
 garden: {name:'水榭听风',accent:'#92cbbd',secondary:'#e3c9aa',base:'#102322',effect:'snow',radius:12,font:'serif'},
};
export const DEFAULT_PROFILE = {theme:'neon',name:'',description:'',quote:'',tags:'',owner:'',accent:'',secondary:'',base:'',font:'',radius:null,opacity:.9,scale:1,offsetX:0,offsetY:0,mirror:false,fit:'contain',image:'',background:'',music:'',musicMode:'local',onlineMusic:null,lyrics:'',effect:'',volume:.6};
const str=(x,n)=>typeof x==='string'?x.slice(0,n):'';
const number=(x,d,a,b)=>Number.isFinite(Number(x))?Math.max(a,Math.min(b,Number(x))):d;
export function cleanProfile(x={}){if(!x||typeof x!=='object'||Array.isArray(x))x={};const p={...DEFAULT_PROFILE};p.theme=Object.hasOwn(THEMES,x.theme)?x.theme:'neon';for(const [k,n] of Object.entries({name:100,description:15000,quote:300,tags:250,owner:100,image:150,background:150,music:150,lyrics:100000}))p[k]=str(x[k],n);for(const k of ['accent','secondary','base'])p[k]=/^#[0-9a-f]{6}$/i.test(x[k]||'')?x[k]:'';p.font=['sans','serif'].includes(x.font)?x.font:'';p.effect=['laser','stars','snow','none'].includes(x.effect)?x.effect:'';p.radius=x.radius==null?null:number(x.radius,18,0,36);p.scale=number(x.scale??1,1,.5,2);p.offsetX=number(x.offsetX??0,0,-60,60);p.mirror=x.mirror===true;p.offsetY=number(x.offsetY??0,0,-40,40);p.opacity=number(x.opacity??.9,.9,.15,1);p.volume=number(x.volume??.6,.6,0,1);p.fit=x.fit==='cover'?'cover':'contain';p.onlineMusic=cleanOnlineMusic(x.onlineMusic);p.musicMode=x.musicMode==='online'&&p.onlineMusic?'online':'local';return p}
export function styleFor(profile){const p=cleanProfile(profile),t=THEMES[p.theme];return {...t,accent:p.accent||t.accent,secondary:p.secondary||t.secondary,base:p.base||t.base,font:p.font||t.font,effect:p.effect||t.effect,radius:p.radius??t.radius}}
export function collectPersonas(power={},active='',activeName=''){const names=power.personas||{},descs=power.persona_descriptions||{};const keys=new Set([...Object.keys(names),...Object.keys(descs)]);if(active)keys.add(active);return [...keys].map(id=>({id,name:typeof names[id]==='string'?names[id]:(id===active?activeName:'未命名人设'),description:typeof descs[id]?.description==='string'?descs[id].description:'',title:typeof descs[id]?.title==='string'?descs[id].title:''}));}
export function parseLrc(text){const out=[];for(const line of String(text).split(/\r?\n/)){const matches=[...line.matchAll(/\[(\d+):(\d{2})(?:[.:](\d{1,3}))?\]/g)];const txt=line.replace(/\[[^\]]*\]/g,'').trim();for(const m of matches)out.push({time:Number(m[1])*60+Number(m[2])+Number('0.'+(m[3]||'0')),text:txt});}return out.sort((a,b)=>a.time-b.time)}
export function lyricAt(lines,time){let result='';for(const l of lines){if(l.time>time)break;result=l.text}return result}
export function parsePackage(raw){if(!raw||raw.format!=='persona-stage'||raw.version!==1)throw Error('这不是千梨镜的布景文件');const profile=cleanProfile(raw.profile);const assets={};let total=0;for(const k of ['image','background','music']){const v=raw.assets?.[k];if(v==null)continue;const pattern=k==='music'?/^data:audio\/(mpeg|mp3|wav|x-wav|ogg|mp4|aac|webm);base64,[A-Za-z0-9+/=]+$/:/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;if(typeof v!=='string'||!pattern.test(v))throw Error('布景里有无法识别的素材');total+=v.length;if(total>40*1024*1024)throw Error('布景文件过大');assets[k]=v;}return {profile,assets}}


// Wardrobes belong to a persona ID, never to a display name.
function cleanArt(art){
 if(!art||typeof art!=='object')return;
 const payload={};
 for(const k of ['prompt','negative_prompt','seed','model','width','height','steps','scale','sampler','scheduler','cfg_rescale']){
  const v=art.payload?.[k];
  if(typeof v==='string'||Number.isFinite(v))payload[k]=typeof v==='string'?str(v,40000):v;
 }
 const original=art.original;
 return {payload,tag:str(art.tag,160),draw:str(art.draw,160),title:str(art.title,200),excerpt:str(art.excerpt,16000),memory:str(art.memory,20000),full_prompt:art.full_prompt===true,
  original:original?{prompt:str(original.prompt,20000),negative_prompt:str(original.negative_prompt,20000),characters:cleanCharacters(original.characters)}:null};
}
function cleanCharacters(list){
 return Array.isArray(list)?list.slice(0,6).filter(c=>c?.prompt).map(c=>({name:str(c.name,80),prompt:str(c.prompt,8000),negative_prompt:str(c.negative_prompt,8000),x:Number.isFinite(c.x)?c.x:.5,y:Number.isFinite(c.y)?c.y:.5})):[];
}
function cleanLook(x={}) {
 if (!x || typeof x !== 'object') x={};
 const pose=cleanProfile(x);
 return {id:str(x.id,150),name:str(x.name,100)||'未命名穿搭',description:str(x.description,20000),positive:str(x.positive,20000),negative:str(x.negative,20000),
 ...(x.art?{art:cleanArt(x.art)}:{}),characters:cleanCharacters(x.characters),image:str(x.image,150),scale:pose.scale,offsetX:pose.offsetX,offsetY:pose.offsetY,mirror:pose.mirror,fit:pose.fit};
}
export function cleanOutfit(x={}){
 const o=cleanLook(x),seen=new Set([o.image]);
 o.versions=[];
 if(Array.isArray(x?.versions))for(const v of x.versions){
  const look=cleanLook(v);
  if(!look.image||seen.has(look.image))continue;
  seen.add(look.image);look.id=o.id;o.versions.push(look);
 }
 if(!o.image&&o.versions.length)selectVersion(o,o.versions[0].image);
 return o;
}
export function selectVersion(o,image){
 if(o.image===image)return;
 const i=o.versions.findIndex(v=>v.image===image);
 if(i<0)throw Error('这张图已移除。');
 const previous=cleanLook(o),next=o.versions[i];
 if(previous.image)o.versions[i]=previous;else o.versions.splice(i,1);
 Object.assign(o,next,{id:previous.id,name:previous.name,description:previous.description,art:next.art});
}
export function addVersion(o,values){
 if(!values.image||[o,...o.versions].some(v=>v.image===values.image))throw Error('图片无效或已保存。');
 const look=cleanLook({...values,id:o.id,name:o.name,description:o.description});
 o.versions.push(look);
 if(!o.image)selectVersion(o,look.image);
 return look;
}
export function removeVersion(o,image){
 if(o.image===image){
  o.image='';delete o.art;
  if(o.versions.length)selectVersion(o,o.versions[0].image);
 }else o.versions=o.versions.filter(v=>v.image!==image);
}
export function cleanWardrobe(x={}) {
 if (!x || typeof x !== 'object') x={};
 const seen=new Set();
 const outfits=(Array.isArray(x.outfits)?x.outfits:[]).map(cleanOutfit).filter(o=>o.id&&!seen.has(o.id)&&seen.add(o.id));
 return {outfits,active:outfits.some(o=>o.id===x.active)?x.active:''};
}
export function gesturePose(initial, from, to, width, height) {
 const p=cleanProfile(initial),a=from.slice(0,2),b=to.slice(0,2);
 if (!a.length || a.length!==b.length) return p;
 const center=points=>({x:points.reduce((n,p)=>n+p.x,0)/points.length,y:points.reduce((n,p)=>n+p.y,0)/points.length});
 const c=center(a),d=center(b);
 let scale=p.scale;
 if(a.length===2){const dist=v=>Math.hypot(v[1].x-v[0].x,v[1].y-v[0].y);if(dist(a)>1)scale*=dist(b)/dist(a)}
 return cleanProfile({...p,scale,offsetX:p.offsetX+(d.x-c.x)/Math.max(1,width)*100,offsetY:p.offsetY+(d.y-c.y)/Math.max(1,height)*100});
}
