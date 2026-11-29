import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const installer=fileURLToPath(new URL('../herdr/install.js',import.meta.url));
const run=(args,cwd)=>spawnSync(process.execPath,[installer,...args],{cwd,encoding:'utf8',timeout:120000});
function setup(t){const root=mkdtempSync(join(tmpdir(),'council native '));t.after(()=>rmSync(root,{recursive:true,force:true}));const app=join(root,'app'),project=join(root,'project'),bin=join(root,'bin 漢');mkdirSync(project);mkdirSync(bin);const exe=join(bin,'codex.exe');copyFileSync(process.execPath,exe);return {root,app,project,exe,mod:join(app,'mods','council')};}
async function createItemJob(engine,project,manager,id){
 const {workItemOperation}=await import(pathToFileURL(join(engine,'lib/work-items.js')).href);
 assert.equal((await workItemOperation('create',{id,title:'Synthetic fixture',roleId:'qa',criteria:['Check']},{project})).success,true);
 const result=await workItemOperation('delegate',{id,timeoutSec:120},{project,manager});assert.equal(result.success,true);assert.ok(result.item.job?.sessionId);
 return result.item.job.sessionId;
}

test('installer pins a native executable, preserves it, replaces revision and clears it', {skip:process.platform!=='win32'}, async t=>{
 const {root,app,project,exe,mod}=setup(t),base=['--app-home',app];
 assert.equal(run(base,project).status,0);
 let config=JSON.parse(readFileSync(join(mod,'config.json')));assert.equal('codexExecutable' in config,false);
 let r=run([...base,'--upgrade','--codex-executable',exe],project);assert.equal(r.status,0,r.stderr);
 const first=JSON.parse(readFileSync(join(mod,'config.json')));assert.ok(first.codexSelectionRevision);assert.equal(first.codexExecutable.toLowerCase(),realpathSync.native(exe).toLowerCase());
 assert.equal(run([...base,'--upgrade'],project).status,0);config=JSON.parse(readFileSync(join(mod,'config.json')));assert.equal(config.codexSelectionRevision,first.codexSelectionRevision);
 r=run([...base,'--upgrade','--codex-executable',join(project,'missing.exe')],project);assert.equal(r.status,1);assert.deepEqual(JSON.parse(readFileSync(join(mod,'config.json'))),config);
 assert.equal(run([...base,'--upgrade','--codex-executable',exe],project).status,0);const second=JSON.parse(readFileSync(join(mod,'config.json')));assert.notEqual(second.codexSelectionRevision,first.codexSelectionRevision);
 const policy=await import(pathToFileURL(join(mod,'engine','lib','codex-policy.js')).href);assert.equal(policy.readPolicy(policy.executingInstall(),project).revision,second.codexSelectionRevision);
 policy.withInstallLock(app,()=>{const blocked=run([...base,'--upgrade','--clear-codex-executable'],project);assert.equal(blocked.status,1);assert.deepEqual(JSON.parse(readFileSync(join(mod,'config.json'))),second)});
 assert.throws(()=>policy.validateCodexExecutable(exe,root),/compatible local native Codex/);
 const alias=join(project,'linked-codex.exe');linkSync(exe,alias);
 assert.throws(()=>policy.validateCodexExecutable(exe,project),/compatible local native Codex/);
 rmSync(alias);
 assert.throws(()=>policy.validateCodexExecutable('codex.exe',project),/compatible local native Codex/);
 const fakeDir=join(root,'invalid');mkdirSync(fakeDir);const fake=join(fakeDir,'codex.exe'),truncated=Buffer.alloc(274);truncated.writeUInt16LE(0x5a4d,0);truncated.writeUInt32LE(0x80,0x3c);truncated.writeUInt32LE(0x4550,0x80);writeFileSync(fake,truncated);assert.throws(()=>policy.validateCodexExecutable(fake,project),/compatible local native Codex/);
 const savedPin=policy.readPolicy(policy.executingInstall(),project);assert.throws(()=>policy.assertPinned(policy.executingInstall(),{...savedPin,machine:'0'.repeat(64)},project),/compatible local native Codex/);
 const otherApp=join(root,'other-install');assert.equal(run(['--app-home',otherApp,'--codex-executable',exe],project).status,0);
 assert.throws(()=>policy.assertPinned({mod:join(otherApp,'mods','council'),appHome:otherApp},savedPin,project),/compatible local native Codex/);
 appendFileSync(exe,Buffer.from([1]));assert.throws(()=>policy.assertPinned(policy.executingInstall(),savedPin,project),/compatible local native Codex/);
 assert.equal(run([...base,'--upgrade','--clear-codex-executable'],project).status,0);config=JSON.parse(readFileSync(join(mod,'config.json')));assert.equal('codexExecutable' in config,false);assert.equal('codexSelectionRevision' in config,false);
 assert.equal(run([...base,'--upgrade','--codex-executable',exe],project).status,0);
 writeFileSync(join(mod,'config.json'),'{broken');assert.throws(()=>policy.readPolicy(policy.executingInstall(),project),/compatible local native Codex/);
 const {TeamStore}=await import(pathToFileURL(join(mod,'engine','herdr','mods','council','runtime','team.mjs')).href),{workItemOperation}=await import(pathToFileURL(join(mod,'engine','lib','work-items.js')).href);
 new TeamStore(project).set({id:'qa',agent:'codex',role:'Verifier',permission:'read'});
 assert.equal((await workItemOperation('create',{id:'wi-corrupt',title:'Test',roleId:'qa',criteria:['Check']},{project})).success,true);
 const denied=await workItemOperation('delegate',{id:'wi-corrupt',ifRevision:1,requestId:'request-1',actor:'operator'},{project});assert.equal(denied.error.code,'invalid_codex_executable');
 const view=await workItemOperation('show',{id:'wi-corrupt'},{project});assert.equal(view.item.state,'draft');assert.equal(view.item.job,null);assert.equal(view.item.lifecycle.revision,1);
});

test('an explicit selection is rejected on unsupported platforms without altering a default install',{skip:process.platform==='win32'},t=>{
 const root=mkdtempSync(join(tmpdir(),'council native '));t.after(()=>rmSync(root,{recursive:true,force:true}));const app=join(root,'app');assert.equal(run(['--app-home',app],root).status,0);
 const file=join(app,'mods','council','config.json'),before=readFileSync(file);const result=run(['--app-home',app,'--upgrade','--codex-executable','C:\\Tools\\codex.exe'],root);assert.equal(result.status,1);assert.deepEqual(readFileSync(file),before);
});

test('policy revocation after alignment rejects before a private brief is created',{skip:process.platform!=='win32'},async t=>{
 const {app,project,exe,mod}=setup(t),base=['--app-home',app];let r=run([...base,'--codex-executable',exe],project);assert.equal(r.status,0,r.stderr);
 const engine=join(mod,'engine'),policy=await import(pathToFileURL(join(engine,'lib','codex-policy.js')).href),{HerdrClient}=await import(pathToFileURL(join(engine,'lib','herdr.js')).href),{alignmentLabel,alignmentKey}=await import(pathToFileURL(join(engine,'herdr','mods','council','runtime','alignment.mjs')).href);
 const binding=policy.readPolicy(policy.executingInstall(),project),terminal={address:'t7',state:'live',reported:true,pid:44,created_ms:55,turn:2,status:{state:'done',app:'codex'}};
 terminal.labels={[alignmentKey]:alignmentLabel(terminal,'aligned').split('=')[1]};const client=new HerdrClient({cwd:project});let sends=0,launches=0;
 client.exec=(args)=>args.includes('run')?(launches++,{success:true,stdout:JSON.stringify({address:'t7'})}):(sends++,{success:true,stdout:JSON.stringify({started:true,turn:2})});
 for(const args of [{agent:'junie',managedTeam:true},{agent:'codex',managedTeam:false},{agent:'codex',managedTeam:true,permission:'unknown'}]){
  const bad=client.launchAgent({name:'team-check',cwd:project,task:'private work',codexBinding:binding,onAdmission:()=>assert.fail('must not admit'),...args});
  assert.equal(bad.success,false);assert.match(bad.error,/managed Codex Team recipe/);
 }assert.equal(launches,0);
 client.waitForAlignment=()=>{const changed=run([...base,'--upgrade','--clear-codex-executable'],project);assert.equal(changed.status,0,changed.stderr);return {state:'aligned',turn:2,pid:44,createdMs:55}};
 client.get=()=>({success:true,details:terminal});const session=join(project,'.agent_workspace','job-1');mkdirSync(session,{recursive:true});
 const result=client.launchAgent({name:'team-check',agent:'codex',managedTeam:true,cwd:project,task:'private work',context:'private context',sessionDir:session,codexBinding:binding,onAdmission:()=>assert.fail('must not admit')});
 assert.equal(result.success,false);assert.equal(result.deliveryUncertain,false);assert.equal(sends,0);assert.equal(existsSync(join(session,'briefs')),false);
 assert.equal(run([...base,'--upgrade','--codex-executable',exe],project).status,0);
 const next=policy.readPolicy(policy.executingInstall(),project);
 client.waitForAlignment=()=>({state:'aligned',turn:2,pid:44,createdMs:55});
 const configFile=join(mod,'config.json'),configBytes=readFileSync(configFile);let readsAtBoundary=0,admittedAtBoundary=0;
 client.get=()=>{if(++readsAtBoundary===2)appendFileSync(configFile,' ');return {success:true,details:terminal}};
 const postRead=client.launchAgent({name:'post-read',agent:'codex',managedTeam:true,cwd:project,task:'private boundary data',context:'private context',sessionDir:session,codexBinding:next,onAdmission:({markAdmission})=>{admittedAtBoundary++;markAdmission()}});
 writeFileSync(configFile,configBytes);
 assert.equal(postRead.success,false);assert.equal(postRead.deliveryUncertain,false);assert.equal(admittedAtBoundary,0);assert.equal(sends,0);assert.equal(existsSync(join(session,'briefs')),false);
 client.get=()=>{assert.equal(run([...base,'--upgrade','--clear-codex-executable'],project).status,0);return {success:true,details:terminal}};
 const raced=client.launchAgent({name:'team-check',agent:'codex',managedTeam:true,cwd:project,task:'private work',context:'private context',sessionDir:session,codexBinding:next,onAdmission:()=>assert.fail('must not admit')});
 assert.equal(raced.success,false);assert.equal(raced.deliveryUncertain,false);assert.equal(sends,0);assert.equal(existsSync(join(session,'briefs')),false);
 assert.equal(run([...base,'--upgrade','--codex-executable',exe],project).status,0);
 const samePathPin=policy.readPolicy(policy.executingInstall(),project);assert.equal(run([...base,'--upgrade','--codex-executable',exe],project).status,0);
 client.get=()=>({success:true,details:terminal});const reselected=client.launchAgent({name:'team-check',agent:'codex',managedTeam:true,cwd:project,task:'private work',context:'private context',sessionDir:session,codexBinding:samePathPin,onAdmission:()=>assert.fail('must not admit')});
 assert.equal(reselected.success,false);assert.equal(reselected.errorKind,'invalid_codex_executable');assert.equal(launches,3);assert.equal(sends,0);assert.equal(existsSync(join(session,'briefs')),false);
 const boundary=fn=>policy.withInstallLock(app,()=>{policy.assertPinned(policy.executingInstall(),samePathPin,project);return fn()});
 for(const message of ['inline private','x'.repeat(9000)]){const denied=client.send('t7',message,{expectedTurn:2,expectedProcess:{pid:44,createdMs:55},boundary,admit:()=>assert.fail('must not admit')});assert.equal(denied.attempted,false)}assert.equal(sends,0);
 const lostPin=policy.readPolicy(policy.executingInstall(),project);let admissions=0;
 client.exec=args=>args.includes('run')?{success:true,stdout:JSON.stringify({address:'t7'})}:(sends++,{success:false,stderr:'lost acknowledgement'});
 const lost=client.launchAgent({name:'team-check',agent:'codex',managedTeam:true,cwd:project,task:'private work',context:'private context',sessionDir:session,codexBinding:lostPin,onAdmission:({markAdmission})=>{admissions++;markAdmission()}});
 assert.equal(lost.success,false);assert.equal(lost.deliveryUncertain,true);assert.equal(admissions,1);assert.equal(sends,1);assert.equal(existsSync(join(session,'briefs','team-check.md')),true);
 const {JobManager}=await import(pathToFileURL(join(engine,'lib','jobs.js')).href),{JobWorker}=await import(pathToFileURL(join(engine,'lib','job-worker.js')).href);
 const manager=new JobManager({cwd:project,workerLauncher:()=>({success:true,address:'t8'})});
 const {TeamStore}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/team.mjs')).href);new TeamStore(project).set({id:'qa',agent:'codex',role:'Verifier',permission:'read'});
 const sessionId=await createItemJob(engine,project,manager,'wi-lost-ack');
 const dir=join(project,'.agent_workspace',sessionId);const worker=new JobWorker({sessionDir:dir,herdr:client});
 const response=await worker.execute();assert.equal(response.success,false);
 const saved=JSON.parse(readFileSync(join(dir,'job.json')));assert.equal(saved.state,'uncertain');assert.equal(saved.deliveryState,'uncertain');assert.equal(saved.privateDelivery.state,'admitted');assert.deepEqual(saved.participant.identity,{pid:44,createdMs:55});assert.equal(sends,2);
 assert.equal(run([...base,'--upgrade','--clear-codex-executable'],project).status,0);
 assert.equal((await new JobWorker({sessionDir:dir,herdr:client}).execute()).success,false);assert.equal(sends,2,'the original attempt must not send twice');
 delete saved.codexBinding;writeFileSync(join(dir,'job.json'),JSON.stringify(saved));assert.equal((await new JobWorker({sessionDir:dir,herdr:client}).execute()).success,false);assert.equal((await manager.getStatus(sessionId)).success,false);assert.equal(sends,2);
});

test('loss of both binding fields and marker fails closed on the original pinned job',{skip:process.platform!=='win32'},async t=>{
 const {app,project,exe,mod}=setup(t);assert.equal(run(['--app-home',app,'--codex-executable',exe],project).status,0);
 const engine=join(mod,'engine'),policy=await import(pathToFileURL(join(engine,'lib/codex-policy.js')).href),
  {JobManager}=await import(pathToFileURL(join(engine,'lib/jobs.js')).href),{JobWorker}=await import(pathToFileURL(join(engine,'lib/job-worker.js')).href);
 const pin=policy.readPolicy(policy.executingInstall(),project),{TeamStore}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/team.mjs')).href),store=new TeamStore(project);
 const team=store.set({id:'qa',agent:'codex',role:'Verifier',permission:'read'});
 let workers=0,launches=0;const manager=new JobManager({cwd:project,workerLauncher:()=>{workers++;return {success:true,address:'t8'}}});
 const sessionId=await createItemJob(engine,project,manager,'wi-lost-all');
 const task='Work item wi-lost-all: Synthetic fixture\n\nAcceptance criteria:\n1. Check\n\nProvide a handoff covering the criteria and any remaining steps.';
 const options={sessionId,task,timeoutSec:120,agent:'codex',permission:'read',team,workItemId:'wi-lost-all',teamName:'team-qa',codexBinding:pin};
 const dir=join(project,'.agent_workspace',sessionId),jobPath=join(dir,'job.json'),job=JSON.parse(readFileSync(jobPath));
 delete job.codexBinding;delete job.codexBindingRequired;writeFileSync(jobPath,JSON.stringify(job));rmSync(join(dir,'.codex-native-binding'));
 const worker=new JobWorker({sessionDir:dir,herdr:{terminalId:null,launchAgent(){launches++;throw Error('unexpected launch')}}});
 assert.equal((await worker.execute()).success,false);assert.equal(launches,0);assert.equal((await manager.startJob(options)).success,false);assert.equal(workers,1);
 const legacy={...options,sessionId:'default-job',codexBinding:null};assert.equal((await manager.startJob(legacy)).success,true);assert.equal((await manager.startJob(legacy)).reconnect,true);assert.equal(workers,2);
});

test('pinned work items derive private material from prior sources without new copies',{skip:process.platform!=='win32'},async t=>{
 const {app,project,exe,mod}=setup(t);assert.equal(run(['--app-home',app,'--codex-executable',exe],project).status,0);
 const engine=join(mod,'engine'),{TeamStore}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/team.mjs')).href),
  {workItemOperation}=await import(pathToFileURL(join(engine,'lib/work-items.js')).href),{callTeamMember}=await import(pathToFileURL(join(engine,'lib/team.js')).href),
  {JobManager}=await import(pathToFileURL(join(engine,'lib/jobs.js')).href),{JobWorker}=await import(pathToFileURL(join(engine,'lib/job-worker.js')).href),
  {readDelegation}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/delegations.mjs')).href);
 const taskSecret='synthetic-task-7f662',roleSecret='synthetic-role-51af8',store=new TeamStore(project);
 store.set({id:'qa',agent:'codex',role:'Verifier',permission:'read',instructions:roleSecret});let workers=0,launches=0;
 const core={terminalId:null,exec(args){workers++;const wire=JSON.stringify(args);assert.equal(wire.includes(taskSecret),false);assert.equal(wire.includes(roleSecret),false);return {success:true,stdout:'{"address":"t8"}'}},parseJson:JSON.parse,get:()=>({success:false})};
 const manager=new JobManager({cwd:project,herdr:core});
 for(const managed of [false,true]){
  store.set({id:'qa',agent:'codex',role:'Verifier',permission:'read',instructions:roleSecret});
  const id=managed?'wi-private-v2':'wi-private-v1';assert.equal((await workItemOperation('create',{id,title:taskSecret,roleId:'qa',criteria:['Check']},{project})).success,true);
  const input=managed?{id,ifRevision:1,requestId:'request-private',actor:'operator'}:{id};
  const delegated=await workItemOperation('delegate',input,{project,manager}),session=delegated.item.job.sessionId,dir=join(project,'.agent_workspace',session);
  const raw=readFileSync(join(dir,'job.json'),'utf8');assert.equal(raw.includes(taskSecret),false);assert.equal(raw.includes(roleSecret),false);
  for(const file of readdirSync(dir,{withFileTypes:true})){if(file.isFile()){const data=readFileSync(join(dir,file.name),'utf8');assert.equal(data.includes(taskSecret),false);assert.equal(data.includes(roleSecret),false)}}
  const status=await manager.getStatus(session);assert.equal(status.success,true);
  for(const projection of [status,await manager.getResult(session),readDelegation(join(project,'.agent_workspace'),session,true)]){
   const data=JSON.stringify(projection);assert.equal(data.includes(taskSecret),false);assert.equal(data.includes(roleSecret),false);
  }
  const saved=JSON.parse(raw);assert.equal(JSON.stringify(saved).includes(taskSecret),false);
  store.set({id:'qa',agent:'codex',role:'Verifier',permission:'read',instructions:'later-role-value'});
  const herdr={terminalId:null,launchAgent(args){launches++;assert.match(args.task,new RegExp(taskSecret));assert.match(args.context(),new RegExp(roleSecret));
   const disk=readFileSync(join(dir,'job.json'),'utf8');assert.equal(disk.includes(taskSecret),false);assert.equal(disk.includes(roleSecret),false);
   return {success:false,address:'t7',deliveryUncertain:false,error:'fixture refusal'};}};
  await new JobWorker({sessionDir:dir,herdr}).execute();
 }
 assert.equal(launches,2);assert.equal(workers,2);
 assert.equal(existsSync(join(project,'.agent_workspace','team-private')),false);
});

test('a pinned one-off Team task is held off disk and delivered to the attested worker',{skip:process.platform!=='win32'},async t=>{
 const {root,app,project,exe,mod}=setup(t);assert.equal(run(['--app-home',app,'--codex-executable',exe],project).status,0);
 const engine=join(mod,'engine'),{TeamStore}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/team.mjs')).href),
  {JobManager}=await import(pathToFileURL(join(engine,'lib/jobs.js')).href),{callTeamMember}=await import(pathToFileURL(join(engine,'lib/team.js')).href);
 const task='\uFEFF 2026-11-29T10:00:00.000Z 漢ü 🐈 synthetic-one-off-task-e533 \n',role='synthetic-one-off-role-c817';new TeamStore(project).set({id:'qa',agent:'codex',role:'Verifier',permission:'read',instructions:role});
 const harness=join(root,'worker.mjs'),resultFile=join(root,'receipt.json');
 writeFileSync(harness,`import {readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {createHash} from 'node:crypto';import {JobWorker} from ${JSON.stringify(pathToFileURL(join(engine,'lib/job-worker.js')).href)};const dir=process.argv[2],job=JSON.parse(readFileSync(join(dir,'job.json')));const herdr={terminalId:'t8',get(){return {success:true,details:{address:'t8',state:'live',pid:process.pid,created_ms:55,labels:{'council.worker':job.worker.label}}}},launchAgent(args){writeFileSync(${JSON.stringify(resultFile)},JSON.stringify({taskSha256:createHash('sha256').update(args.task).digest('hex'),rolePresent:args.context().includes('Role responsibilities:')}));return {success:false,address:'t7',deliveryUncertain:false,error:'fixture refusal'}}};await new JobWorker({sessionDir:dir,herdr}).execute();`);
 let child,workerLabel;const core={terminalId:null,get(){return {success:true,details:{address:'t8',state:'live',pid:child.pid,created_ms:55,labels:{'council.worker':workerLabel}}}}};
 const manager=new JobManager({cwd:project,herdr:core,workerLauncher:({sessionDir,job})=>{workerLabel=job.worker.label;child=spawn(process.execPath,[harness,sessionDir],{windowsHide:true,stdio:'ignore'});return {success:true,address:'t8'}}});
 const result=await callTeamMember(manager,{member:'qa',task,sessionId:'team-private',timeoutSec:30});assert.equal(result.success,true);
 if(child.exitCode===null)await new Promise(resolve=>child.once('exit',resolve));
 const {createHash}=await import('node:crypto'),evidence=JSON.parse(readFileSync(resultFile));assert.equal(evidence.taskSha256,createHash('sha256').update(task).digest('hex'));assert.equal(evidence.rolePresent,true);
 const dir=join(project,'.agent_workspace','team-private');for(const f of readdirSync(dir,{withFileTypes:true}))if(f.isFile()){const raw=readFileSync(join(dir,f.name),'utf8');assert.equal(raw.includes(task),false);assert.equal(raw.includes(role),false)}
 const again=await callTeamMember(manager,{member:'qa',task,sessionId:'team-private',timeoutSec:30});assert.equal(again.success,false);assert.equal(again.state,'failed');
 const changed=await callTeamMember(manager,{member:'qa',task:task.trim(),sessionId:'team-private',timeoutSec:30});assert.equal(changed.success,false);assert.match(changed.error,/fingerprint mismatch/);
});

test('an absent host or altered installed broker refuses a Team call before reservation',{skip:process.platform!=='win32'},async t=>{
 const {app,project,exe,mod}=setup(t);assert.equal(run(['--app-home',app,'--codex-executable',exe],project).status,0);
 const engine=join(mod,'engine'),{TeamStore}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/team.mjs')).href),
  {JobManager}=await import(pathToFileURL(join(engine,'lib/jobs.js')).href),{callTeamMember}=await import(pathToFileURL(join(engine,'lib/team.js')).href);
 new TeamStore(project).set({id:'qa',agent:'codex',role:'Verifier',permission:'read'});let spawned=0;
 const workerLauncher=()=>{spawned++;return {success:true,address:'t8'}};
 const absent=new JobManager({cwd:project,workerLauncher,privateBrokerPreflight:()=>{throw Error('host missing')}});
 assert.equal((await callTeamMember(absent,{member:'qa',task:'fixture',sessionId:'host-missing',timeoutSec:30})).success,false);
 assert.equal(existsSync(join(project,'.agent_workspace','host-missing')),false);assert.equal(spawned,0);
 appendFileSync(join(engine,'lib/private-handoff-broker.ps1'),' ');
 const damaged=new JobManager({cwd:project,workerLauncher});assert.equal((await callTeamMember(damaged,{member:'qa',task:'fixture',sessionId:'broker-damaged',timeoutSec:30})).success,false);
 assert.equal(existsSync(join(project,'.agent_workspace','broker-damaged')),false);assert.equal(spawned,0);
});

test('a failed Team handoff before or after receipt cannot launch or replay',{skip:process.platform!=='win32',timeout:45000},async t=>{
 const {root,app,project,exe,mod}=setup(t);assert.equal(run(['--app-home',app,'--codex-executable',exe],project).status,0);
 const engine=join(mod,'engine'),{TeamStore}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/team.mjs')).href),
  {JobManager}=await import(pathToFileURL(join(engine,'lib/jobs.js')).href),{callTeamMember}=await import(pathToFileURL(join(engine,'lib/team.js')).href);
 new TeamStore(project).set({id:'qa',agent:'codex',role:'Verifier',permission:'read',instructions:'synthetic-role-fault'});
 const harness=join(root,'fault-worker.mjs'),launchFile=join(root,'unexpected-launch');
 writeFileSync(harness,`import {readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {JobWorker} from ${JSON.stringify(pathToFileURL(join(engine,'lib/job-worker.js')).href)};const dir=process.argv[2],job=JSON.parse(readFileSync(join(dir,'job.json')));const herdr={terminalId:'t8',get(){return {success:true,details:{address:'t8',state:'live',pid:process.pid,created_ms:55,labels:{'council.worker':job.worker.label}}}},launchAgent(){writeFileSync(${JSON.stringify(launchFile)},'unexpected');throw Error('unexpected')}};await new JobWorker({sessionDir:dir,herdr}).execute();`);
 for(const mode of ['before-ack','wrong-generation','after-ack','worker-death']){
  let child,label,gets=0,launches=0;const core={terminalId:null,get(){gets++;if(mode==='worker-death'&&gets===3){child.kill();return {success:false}}if((mode==='before-ack'&&gets===1)||(mode==='after-ack'&&gets===3))return {success:false};return {success:true,details:{address:'t8',state:'live',pid:child.pid,created_ms:mode==='wrong-generation'&&gets===2?56:55,labels:{'council.worker':label}}}}};
  const manager=new JobManager({cwd:project,herdr:core,workerLauncher:({sessionDir,job})=>{launches++;label=job.worker.label;child=spawn(process.execPath,[harness,sessionDir],{windowsHide:true,stdio:'ignore'});return {success:true,address:'t8'}}});
  const input={member:'qa',task:'synthetic-task-fault',sessionId:`team-${mode}`,timeoutSec:15};assert.equal((await callTeamMember(manager,input)).success,false);
  if(child.exitCode===null)await new Promise(resolve=>child.once('exit',resolve));
  const raw=readFileSync(join(project,'.agent_workspace',input.sessionId,'job.json'),'utf8'),job=JSON.parse(raw);
  assert.equal(job.state,mode==='worker-death'?'starting':'uncertain');assert.equal(existsSync(launchFile),false);assert.equal(raw.includes(input.task),false);assert.equal(raw.includes('synthetic-role-fault'),false);
  if(mode==='wrong-generation')assert.equal(job.privateSource.receipt,undefined);
  if(mode==='after-ack'||mode==='worker-death')assert.equal(job.privateSource.receipt.sessionId,input.sessionId);
  assert.equal((await callTeamMember(manager,input)).success,true);assert.equal(launches,1);
 }
});

test('policy damage during final terminal observation leaves the original job without admission or private copies',{skip:process.platform!=='win32'},async t=>{
 const {app,project,exe,mod}=setup(t);assert.equal(run(['--app-home',app,'--codex-executable',exe],project).status,0);
 const engine=join(mod,'engine'),{TeamStore}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/team.mjs')).href),
  {JobManager}=await import(pathToFileURL(join(engine,'lib/jobs.js')).href),{JobWorker}=await import(pathToFileURL(join(engine,'lib/job-worker.js')).href),
  {HerdrClient}=await import(pathToFileURL(join(engine,'lib/herdr.js')).href),{alignmentLabel,alignmentKey}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/alignment.mjs')).href);
 new TeamStore(project).set({id:'qa',agent:'codex',role:'Verifier',permission:'read',instructions:'synthetic-private-role'});
 const manager=new JobManager({cwd:project,workerLauncher:()=>({success:true,address:'t8'})}),session=await createItemJob(engine,project,manager,'wi-policy-race');
 const dir=join(project,'.agent_workspace',session),file=join(mod,'config.json'),config=readFileSync(file),client=new HerdrClient({cwd:project});let reads=0,sends=0;
 const terminal={address:'t7',state:'live',reported:true,pid:44,created_ms:55,turn:2,status:{state:'done',app:'codex'}};
 terminal.labels={[alignmentKey]:alignmentLabel(terminal,'aligned').split('=')[1]};client.waitForAlignment=()=>({state:'aligned',turn:2,pid:44,createdMs:55});
 client.get=()=>{if(++reads===2)appendFileSync(file,' ');return {success:true,details:terminal}};
 client.exec=args=>args.includes('run')?{success:true,stdout:JSON.stringify({address:'t7'})}:(sends++,{success:true,stdout:JSON.stringify({started:true,turn:2})});
 try { assert.equal((await new JobWorker({sessionDir:dir,herdr:client}).execute()).success,false); } finally {writeFileSync(file,config)}
 const raw=readFileSync(join(dir,'job.json'),'utf8'),saved=JSON.parse(raw);
 assert.equal(saved.state,'failed');assert.equal(saved.privateDelivery,undefined);assert.equal(sends,0);assert.equal(existsSync(join(dir,'briefs')),false);
 assert.equal(raw.includes('synthetic-private-role'),false);assert.equal(raw.includes('Synthetic fixture'),false);
});

test('changed work-item source is rejected before readiness spawn',{skip:process.platform!=='win32'},async t=>{
 const {app,project,exe,mod}=setup(t);assert.equal(run(['--app-home',app,'--codex-executable',exe],project).status,0);
 const engine=join(mod,'engine'),{TeamStore}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/team.mjs')).href),
  {JobManager}=await import(pathToFileURL(join(engine,'lib/jobs.js')).href),{JobWorker}=await import(pathToFileURL(join(engine,'lib/job-worker.js')).href);
 new TeamStore(project).set({id:'qa',agent:'codex',role:'Verifier',permission:'read',instructions:'synthetic-original-role'});
 const manager=new JobManager({cwd:project,workerLauncher:()=>({success:true,address:'t8'})}),session=await createItemJob(engine,project,manager,'wi-source-change');
 const definition=join(project,'.agent_workspace','.work-items','wi-source-change','00000001.json'),item=JSON.parse(readFileSync(definition));item.title='synthetic-changed-title';writeFileSync(definition,JSON.stringify(item));
 let launches=0;const dir=join(project,'.agent_workspace',session),worker=new JobWorker({sessionDir:dir,herdr:{terminalId:null,launchAgent(){launches++}}});
 assert.equal((await worker.execute()).success,false);assert.equal(launches,0);const raw=readFileSync(join(dir,'job.json'),'utf8'),job=JSON.parse(raw);
 assert.equal(job.state,'failed');assert.match(job.error,/cannot be verified/);assert.equal(raw.includes('synthetic-changed-title'),false);assert.equal(raw.includes('synthetic-original-role'),false);
});

test('a v2 attempt preserves its public snapshot without copying private role instructions or the composed brief',{skip:process.platform!=='win32'},async t=>{
 const {app,project,exe,mod}=setup(t);assert.equal(run(['--app-home',app,'--codex-executable',exe],project).status,0);
 const engine=join(mod,'engine'),{TeamStore}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/team.mjs')).href),
  {JobManager}=await import(pathToFileURL(join(engine,'lib/jobs.js')).href),{workItemOperation}=await import(pathToFileURL(join(engine,'lib/work-items.js')).href);
 const publicTitle='synthetic-public-definition-5be9',privateRole='synthetic-private-role-e124';new TeamStore(project).set({id:'qa',agent:'codex',role:'Verifier',permission:'read',instructions:privateRole});
 const manager=new JobManager({cwd:project,workerLauncher:()=>({success:true,address:'t8'})});
 assert.equal((await workItemOperation('create',{id:'wi-v2-copy',title:publicTitle,roleId:'qa',criteria:['Check']},{project})).success,true);
 const result=await workItemOperation('delegate',{id:'wi-v2-copy',ifRevision:1,requestId:'request-private',actor:'operator'},{project,manager});assert.equal(result.success,true);
 const event=readFileSync(join(project,'.agent_workspace','.work-items','wi-v2-copy','lifecycle','00000002.json'),'utf8');
 const record=JSON.parse(event);assert.equal(record.data.definition.title,publicTitle);assert.equal(record.data.definition.roleId,'qa');assert.deepEqual(record.data.definition.criteria,['Check']);
 assert.equal(event.includes(privateRole),false);assert.equal(event.includes('Provide a handoff covering the criteria and any remaining steps.'),false);
 const shown=await workItemOperation('show',{id:'wi-v2-copy'},{project});assert.equal(shown.success,true);assert.equal(shown.item.title,publicTitle);
});

test('the send admission wraps inline and stdio transports after terminal verification', async()=>{
 const {HerdrClient}=await import('../lib/herdr.js'),{alignmentLabel,alignmentKey}=await import('../herdr/mods/council/runtime/alignment.mjs');
 const terminal={address:'t7',state:'live',reported:true,pid:44,created_ms:55,turn:2,status:{state:'done',app:'codex'}};terminal.labels={[alignmentKey]:alignmentLabel(terminal,'aligned').split('=')[1]};
 const client=new HerdrClient();client.get=()=>({success:true,details:terminal});let calls=[],admissions=0,locked=false;
 client.exec=(args,options)=>{assert.equal(locked,true);calls.push(args[0]);return args[0]==='connect'?{success:true,stdout:JSON.stringify({jsonrpc:'2.0',id:1,result:{started:true,turn:2}})}:{success:true,stdout:JSON.stringify({started:true,turn:2})}};
 const options={expectedTurn:2,expectedProcess:{pid:44,createdMs:55},admit:(_terminal,mark)=>{assert.equal(locked,true);admissions++;mark()},boundary:fn=>{locked=true;try{return fn()}finally{locked=false}}};
 assert.equal(client.send('t7','inline',options).success,true);assert.equal(client.send('t7','x'.repeat(9000),options).success,true);assert.deepEqual(calls,['send','connect']);assert.equal(admissions,2);
 assert.equal(client.send('t7','private',{...options,expectedProcess:{pid:99,createdMs:55}}).attempted,false);assert.equal(admissions,2);
 terminal.status.state='idle';calls=[];
 client.exec=(args,opts)=>{calls.push(args[0]==='connect'?JSON.parse(opts.input).params.if:args[args.indexOf('--if')+1]);return args[0]==='connect'?{success:true,stdout:JSON.stringify({jsonrpc:'2.0',id:1,result:{started:true,turn:2}})}:{success:true,stdout:JSON.stringify({started:true,turn:2})}};
 assert.equal(client.send('t7','inline',options).success,true);assert.equal(client.send('t7','x'.repeat(9000),options).success,true);assert.deepEqual(calls,['idle','idle']);
});

test('a changed process or turn inside admission never exposes private content', async t=>{
 const {HerdrClient}=await import('../lib/herdr.js'),{alignmentLabel,alignmentKey}=await import('../herdr/mods/council/runtime/alignment.mjs');
 for (const change of ['process','turn']) for (const size of ['inline','stdio']) {
  const root=mkdtempSync(join(tmpdir(),'council boundary '));t.after(()=>rmSync(root,{recursive:true,force:true}));
  const original={address:'t7',state:'live',reported:true,pid:44,created_ms:55,turn:2,status:{state:'done',app:'codex'}};
  original.labels={[alignmentKey]:alignmentLabel(original,'aligned').split('=')[1]};
  const changed={...original,...(change==='process'?{pid:45,created_ms:56}:{turn:3})};
  changed.labels={[alignmentKey]:alignmentLabel(changed,'aligned').split('=')[1]};
  const client=new HerdrClient();let inside=false,sends=0,admissions=0;
  client.get=()=>({success:true,details:inside?changed:original});client.exec=()=>{sends++;return {success:true,stdout:'{}'}};
  const marker=join(root,'marker'),brief=join(root,'brief');
  const result=client.send('t7',()=>{writeFileSync(brief,size==='inline'?'private':'x'.repeat(9000));return size==='inline'?'private':'x'.repeat(9000)}, {
   expectedTurn:2,expectedProcess:{pid:44,createdMs:55},boundary:fn=>{inside=true;return fn()},
   admit:(_terminal,mark)=>{admissions++;writeFileSync(marker,'admitted');mark()}
  });
  assert.equal(result.attempted,false,`${change}/${size}`);assert.equal(sends,0);assert.equal(admissions,0);assert.equal(existsSync(marker),false);assert.equal(existsSync(brief),false);
 }
});

test('a pinned acknowledgement requires the same process after submission and never replays uncertainty', {skip:process.platform!=='win32'}, async t=>{
 const {app,project,exe,mod}=setup(t);assert.equal(run(['--app-home',app,'--codex-executable',exe],project).status,0);
 const engine=join(mod,'engine'),{HerdrClient}=await import(pathToFileURL(join(engine,'lib/herdr.js')).href),
  policy=await import(pathToFileURL(join(engine,'lib/codex-policy.js')).href),{JobManager}=await import(pathToFileURL(join(engine,'lib/jobs.js')).href),
  {JobWorker}=await import(pathToFileURL(join(engine,'lib/job-worker.js')).href),{alignmentLabel,alignmentKey}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/alignment.mjs')).href);
 const binding=policy.readPolicy(policy.executingInstall(),project),{TeamStore}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/team.mjs')).href);
 new TeamStore(project).set({id:'qa',agent:'codex',role:'Verifier',permission:'read'});
 const original={address:'t7',state:'live',reported:true,pid:44,created_ms:55,turn:2,status:{state:'done',app:'codex'}};
 original.labels={[alignmentKey]:alignmentLabel(original,'aligned').split('=')[1]};
 for(const mode of ['replaced','unavailable','ambiguous','throws','advanced']){
  const client=new HerdrClient({cwd:project});let sends=0,launches=0,reads=0,waits=0,captures=0;
  client.waitForAlignment=()=>({state:'aligned',turn:2,pid:44,createdMs:55});
  client.get=()=>{reads++;if(sends===0)return {success:true,details:original};
   if(mode==='replaced')return {success:true,details:{...original,pid:99,created_ms:101}};
   if(mode==='unavailable')return {success:false,error:'not found'};
   if(mode==='ambiguous')return {success:true,details:{address:'t7',state:'live',pid:44}};
   if(mode==='throws')throw Error('readback failed');
   return {success:true,details:{...original,turn:3,status:{state:'working',app:'codex'}}};};
  client.exec=args=>args.includes('run')?(launches++,{success:true,stdout:JSON.stringify({address:'t7'})}):(sends++,{success:true,stdout:JSON.stringify({started:true,turn:2})});
  client.wait=()=>{waits++;throw Error('must not wait')};client.captureTurn=()=>{captures++;throw Error('must not capture')};
  if(mode==='advanced'){
   const result=client.launchAgent({name:'team-check',agent:'codex',managedTeam:true,cwd:project,task:'private work',codexBinding:binding,onAdmission:({markAdmission})=>markAdmission()});
   assert.equal(result.success,true);assert.equal(result.details.first_message.sent,true);assert.equal(sends,1);assert.equal(reads,3);continue;
  }
  const manager=new JobManager({cwd:project,workerLauncher:()=>({success:true,address:'t8'})});
  const sessionId=await createItemJob(engine,project,manager,`wi-ack-${mode}`);
  const dir=join(project,'.agent_workspace',sessionId),worker=new JobWorker({sessionDir:dir,herdr:client});
  assert.equal((await worker.execute()).success,false);const saved=JSON.parse(readFileSync(join(dir,'job.json')));
  assert.equal(saved.state,'uncertain');assert.equal(saved.deliveryState,'uncertain');assert.equal(saved.privateDelivery.state,'admitted');
  assert.deepEqual(saved.participant.identity,{pid:44,createdMs:55});assert.equal(reads,3);assert.equal(sends,1);assert.equal(waits,0);assert.equal(captures,0);
  assert.equal((await new JobWorker({sessionDir:dir,herdr:client}).execute()).success,false);assert.equal(launches,1);assert.equal(sends,1);assert.equal(waits,0);assert.equal(captures,0);
 }
});

test('a deadline reached after submission leaves the pinned delivery uncertain', async()=>{
 const {HerdrClient}=await import('../lib/herdr.js'),{alignmentLabel,alignmentKey}=await import('../herdr/mods/council/runtime/alignment.mjs');
 const terminal={address:'t7',state:'live',reported:true,pid:44,created_ms:55,turn:2,status:{state:'done',app:'codex'}};
 terminal.labels={[alignmentKey]:alignmentLabel(terminal,'aligned').split('=')[1]};
 const client=new HerdrClient();let now=1000,reads=0,sends=0;const originalNow=Date.now;
 try{
  Date.now=()=>now;client.get=()=>{reads++;return {success:true,details:terminal}};
  client.exec=()=>{sends++;now=1100;return {success:true,stdout:JSON.stringify({started:true,turn:2})}};
  const result=client.send('t7','private',{timeout:100,expectedTurn:2,expectedProcess:{pid:44,createdMs:55},boundary:fn=>fn(),admit:(_t,mark)=>mark()});
  assert.equal(result.success,false);assert.equal(result.attempted,true);assert.equal(sends,1);assert.equal(reads,2);
 }finally{Date.now=originalNow}
});

test('work-item dispatch refuses a role changed after preflight', {skip:process.platform!=='win32'}, async t=>{
 const {app,project,exe,mod}=setup(t);assert.equal(run(['--app-home',app,'--codex-executable',exe],project).status,0);
 const engine=join(mod,'engine'),{TeamStore}=await import(pathToFileURL(join(engine,'herdr/mods/council/runtime/team.mjs')).href),
  {workItemOperation}=await import(pathToFileURL(join(engine,'lib/work-items.js')).href),{callTeamMember}=await import(pathToFileURL(join(engine,'lib/team.js')).href),
  {JobManager}=await import(pathToFileURL(join(engine,'lib/jobs.js')).href);
 let launches=0;const manager=new JobManager({cwd:project,workerLauncher:()=>{launches++;return {success:true,address:'t1'}}});
 const store=new TeamStore(project),set=(agent,permission='read')=>store.set({id:'qa',agent,role:'Verifier',permission});
 for(const [index,initial,next,permission,managed] of [['1','codex','junie','read',false],['3','codex','codex','write',false],['4','codex','junie','read',true],['5','codex','codex','write',true],['6','junie','codex','read',true],['2','junie','codex','read',false]]){
  set(initial);const id=`wi-role-${index}`;assert.equal((await workItemOperation('create',{id,title:'Test',roleId:'qa',criteria:['Check']},{project})).success,true);
  const input=managed?{id,ifRevision:1,requestId:`request-${index}`,actor:'operator'}:{id};
  const r=await workItemOperation('delegate',input,{project,manager,callTeamMember:async(m,args,internal)=>{set(next,permission);if(index==='2')writeFileSync(join(mod,'config.json'),'{broken');return callTeamMember(m,args,internal)}});
  assert.equal(launches,0);assert.equal(r.item.state,'needs_attention');assert.match(r.item.nextAction,/role changed/i);
  const shown=await workItemOperation('show',{id},{project});assert.match(shown.item.nextAction,/role changed/i);assert.equal(shown.item.canDelegate,false);
  if(index==='2')break;
 }
});
