import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

export function startCollector({node,script,args,onRecord=()=>{},armDeadlineMs=15000}) {
 const child=spawn(node,[script,...args],{stdio:['ignore','pipe','ignore']});
 const records=[],lines=createInterface({input:child.stdout});
 let armedResolve,doneResolve,armedDone=false,done=false;
 const armed=new Promise(r=>{armedResolve=r}),completed=new Promise(r=>{doneResolve=r});
 const finishArmed=value=>{if(armedDone)return;armedDone=true;clearTimeout(timer);armedResolve(value)};
 const finish=(code,signal)=>{if(done)return;done=true;finishArmed(false);lines.close();doneResolve({code,signal,records})};
 const timer=setTimeout(()=>finishArmed(false),armDeadlineMs);
 lines.on('line',line=>{try{const value=JSON.parse(line);records.push(value);onRecord(value);if(value.stage==='collector_armed')finishArmed(true)}catch{}});
 child.once('error',()=>finish(null,'spawn_error'));child.once('close',(code,signal)=>finish(code,signal));
 return {armed,completed,running:()=>!done,cancel:()=>{if(!done)child.kill('SIGTERM')}};
}
