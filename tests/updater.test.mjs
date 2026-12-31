import test from 'node:test';
import assert from 'node:assert/strict';
import {requestExtension,VERSION} from '../updater.mjs';
import {readFileSync} from 'node:fs';
const folder='third-party/persona-stage',headers={'X-CSRF-Token':'test'};
const reply=data=>({ok:true,json:async()=>data});
const entries=[{name:'third-party/meow',type:'global'},{name:folder,type:'local'}];
test('manifest version',()=>assert.equal(JSON.parse(readFileSync(new URL('../manifest.json',import.meta.url))).version,VERSION));
for(const type of ['local','global'])test(type+' update targets only installed folder',async()=>{
 const sequence=[];
 await requestExtension(folder,headers,'update',async(url,opts)=>{
  sequence.push(url);assert.equal(opts.headers,headers);
  if(url.endsWith('/discover'))return reply([entries[0],{name:folder,type}]);
  assert.deepEqual(JSON.parse(opts.body),{extensionName:'persona-stage',global:type==='global'});
  return reply({shortCommitHash:'abc1234',isUpToDate:false});
 },async()=>sequence.push('save'));
 assert.deepEqual(sequence,['/api/extensions/discover','save','/api/extensions/update']);
});
test('version never updates and uses actual branch',async()=>{
 const result=await requestExtension(folder,headers,'version',async url=>{
  if(url.endsWith('/discover'))return reply(entries);
  assert.equal(url,'/api/extensions/version');
  return reply({currentBranchName:'codex/qianli-mirror',currentCommitHash:'abcdef',isUpToDate:false});
 });
 assert.equal(result.currentBranchName,'codex/qianli-mirror');assert.equal(result.isUpToDate,false);
});
test('missing and duplicate installation cannot update',async()=>{
 for(const data of [[],[...entries,entries[1]]])await assert.rejects(requestExtension(folder,headers,'update',async()=>reply(data)),/唯一/);
});
test('HTTP and invalid success fail closed',async()=>{
 for(const r of [{ok:false,status:403},reply({})])await assert.rejects(requestExtension(folder,headers,'update',async url=>url.endsWith('discover')?reply(entries):r),/403|无效/);
});
