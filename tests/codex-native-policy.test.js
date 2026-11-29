import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const installer=fileURLToPath(new URL('../herdr/install.js',import.meta.url));
const run=(args,cwd)=>spawnSync(process.execPath,[installer,...args],{cwd,encoding:'utf8',timeout:120000});
function setup(t){const root=mkdtempSync(join(tmpdir(),'council native '));t.after(()=>rmSync(root,{recursive:true,force:true}));const app=join(root,'app'),project=join(root,'project'),bin=join(root,'bin 漢');mkdirSync(project);mkdirSync(bin);const exe=join(bin,'codex.exe');copyFileSync(process.execPath,exe);return {root,app,project,exe,mod:join(app,'mods','council')};}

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
 client.get=()=>{assert.equal(run([...base,'--upgrade','--clear-codex-executable'],project).status,0);return {success:true,details:terminal}};
 const raced=client.launchAgent({name:'team-check',agent:'codex',managedTeam:true,cwd:project,task:'private work',context:'private context',sessionDir:session,codexBinding:next,onAdmission:()=>assert.fail('must not admit')});
 assert.equal(raced.success,false);assert.equal(raced.deliveryUncertain,false);assert.equal(sends,0);assert.equal(existsSync(join(session,'briefs')),false);
 assert.equal(run([...base,'--upgrade','--codex-executable',exe],project).status,0);
 const samePathPin=policy.readPolicy(policy.executingInstall(),project);assert.equal(run([...base,'--upgrade','--codex-executable',exe],project).status,0);
 client.get=()=>({success:true,details:terminal});const reselected=client.launchAgent({name:'team-check',agent:'codex',managedTeam:true,cwd:project,task:'private work',context:'private context',sessionDir:session,codexBinding:samePathPin,onAdmission:()=>assert.fail('must not admit')});
 assert.equal(reselected.success,false);assert.equal(reselected.errorKind,'invalid_codex_executable');assert.equal(launches,2);assert.equal(sends,0);assert.equal(existsSync(join(session,'briefs')),false);
 const boundary=fn=>policy.withInstallLock(app,()=>{policy.assertPinned(policy.executingInstall(),samePathPin,project);return fn()});
 for(const message of ['inline private','x'.repeat(9000)]){const denied=client.send('t7',message,{expectedTurn:2,expectedProcess:{pid:44,createdMs:55},boundary,admit:()=>assert.fail('must not admit')});assert.equal(denied.attempted,false)}assert.equal(sends,0);
 const lostPin=policy.readPolicy(policy.executingInstall(),project);let admissions=0;
 client.exec=args=>args.includes('run')?{success:true,stdout:JSON.stringify({address:'t7'})}:(sends++,{success:false,stderr:'lost acknowledgement'});
 const lost=client.launchAgent({name:'team-check',agent:'codex',managedTeam:true,cwd:project,task:'private work',context:'private context',sessionDir:session,codexBinding:lostPin,onAdmission:({markAdmission})=>{admissions++;markAdmission()}});
 assert.equal(lost.success,false);assert.equal(lost.deliveryUncertain,true);assert.equal(admissions,1);assert.equal(sends,1);assert.equal(existsSync(join(session,'briefs','team-check.md')),true);
 const {JobManager}=await import(pathToFileURL(join(engine,'lib','jobs.js')).href),{JobWorker}=await import(pathToFileURL(join(engine,'lib','job-worker.js')).href);
 const manager=new JobManager({cwd:project,workerLauncher:()=>({success:true,address:'t8'})});
 const team={id:'qa',agent:'codex',role:'Verifier',model:'',permission:'read',instructions:'',reportsTo:''};
 const started=await manager.startJob({sessionId:'loss-job',task:'private work',timeoutSec:120,agent:'codex',permission:'read',team,teamName:'team-check',codexBinding:lostPin});assert.equal(started.success,true);
 const dir=join(project,'.agent_workspace','loss-job');const worker=new JobWorker({sessionDir:dir,herdr:client});
 const response=await worker.execute();assert.equal(response.success,false);
 const saved=JSON.parse(readFileSync(join(dir,'job.json')));assert.equal(saved.state,'uncertain');assert.equal(saved.deliveryState,'uncertain');assert.equal(saved.privateDelivery.state,'admitted');assert.deepEqual(saved.participant.identity,{pid:44,createdMs:55});assert.equal(sends,2);
 assert.equal(run([...base,'--upgrade','--clear-codex-executable'],project).status,0);
 assert.equal((await new JobWorker({sessionDir:dir,herdr:client}).execute()).success,false);assert.equal(sends,2,'the original attempt must not send twice');
 delete saved.codexBinding;writeFileSync(join(dir,'job.json'),JSON.stringify(saved));assert.equal((await new JobWorker({sessionDir:dir,herdr:client}).execute()).success,false);assert.equal((await manager.getStatus('loss-job')).success,false);assert.equal(sends,2);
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
 const binding=policy.readPolicy(policy.executingInstall(),project),team={id:'qa',agent:'codex',role:'Verifier',model:'',permission:'read',instructions:'',reportsTo:''};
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
  const manager=new JobManager({cwd:project,workerLauncher:()=>({success:true,address:'t8'})}),sessionId=`ack-${mode}`;
  assert.equal((await manager.startJob({sessionId,task:'private work',timeoutSec:120,agent:'codex',permission:'read',team,teamName:`team-${mode}`,codexBinding:binding})).success,true);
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
