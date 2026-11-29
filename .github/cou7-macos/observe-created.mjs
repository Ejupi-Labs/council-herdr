import { execFile } from 'node:child_process';
import { existsSync, readdirSync, watch } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
const {validate}=createRequire(import.meta.url)('./created-check.cjs'),exec=promisify(execFile);
async function call(node,cli,project,args) {
 const r=await exec(node,[cli,'work-item',...args,'--project',project],{cwd:project,timeout:15000,maxBuffer:1024*1024});
 return JSON.parse(r.stdout);
}
export async function armCreated(project,node,cli,deadlineMs=30000,watchFactory=watch) {
 const initial=await call(node,cli,project,['list']);
 if(initial.success!==true||initial.project!==project||!Array.isArray(initial.items)||initial.items.length!==0||
    !Array.isArray(initial.errors)||initial.errors.length!==0)throw Error('initial_items_not_empty');
 let watcher,timer,settled=false,busy=false,deadlinePassed=false,watcherFailed=false;
 let resolve;
 const result=new Promise(r=>{resolve=r});
 const finish=value=>{if(settled)return;settled=true;clearTimeout(timer);watcher.close();resolve({...value,watcherFailed})};
 const published=()=>{try{const base=join(project,'.agent_workspace','.work-items');return readdirSync(base,{withFileTypes:true})
   .some(e=>e.isDirectory()&&/^wi-[a-z0-9][a-z0-9-]{0,59}$/.test(e.name)&&existsSync(join(base,e.name,'00000001.json')))}catch{return false}};
 const inspect=async reason=>{
  if(settled||busy)return;busy=true;
  try {
   const list=await call(node,cli,project,['list']);
   if(list.items?.length===1){const shown=await call(node,cli,project,['show','--id',list.items[0].id]);finish({...validate(list,shown,project),observation:reason});return}
   if(reason==='deadline'||list.items?.length>1||list.errors?.length)finish({pass:false,reason:'missing_or_nonunique',observation:reason});
  } catch { if(reason==='deadline')finish({pass:false,reason:'readback_failed',observation:reason}); }
  finally {busy=false;if(deadlinePassed&&!settled&&reason!=='deadline')void inspect('deadline')}
 };
 watcher=watchFactory(project,{recursive:true},()=>{if(published())void inspect('filesystem_event')});
 watcher.on('error',()=>{watcherFailed=true;watcher.close()});
 timer=setTimeout(()=>{deadlinePassed=true;void inspect('deadline')},deadlineMs);
 return {result,active:()=>!settled,cancel:()=>finish({pass:false,reason:'cancelled',observation:'cancel'})};
}
