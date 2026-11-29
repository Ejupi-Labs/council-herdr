import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync,existsSync,symlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createConnection} from 'node:net';
import {once} from 'node:events';
import {Readable} from 'node:stream';
import {TeamStore} from '../herdr/mods/council/runtime/team.mjs';
import {matchesDesktopTask} from '../herdr/mods/council/runtime/delegations.mjs';
import {serve,readPrivateRequest,receive,resolveCoreCli,verifyTarget} from '../lib/desktop-team-relay.js';
import {JobManager} from '../lib/jobs.js';
import {callTeamMember} from '../lib/team.js';
import {privateTeamRequest,submitPrivateTeam} from '../herdr/mods/council/desktop-team-channel.js';
const installer=fileURLToPath(new URL('../herdr/install.js',import.meta.url)),hash=s=>createHash('sha256').update(s).digest('hex');

test('unavailable private broker leaves the Team form editable before reservation',async t=>{
 const root=mkdtempSync(join(tmpdir(),'council-broker-refusal-')),old=process.cwd();t.after(()=>{process.chdir(old);rmSync(root,{recursive:true,force:true})});process.chdir(root);
 const role=new TeamStore(root).set({id:'qa',agent:'codex',role:'Verifier'}),task='synthetic task',sessionId='desktop-broker-refusal';
 let launches=0,reads=0,submitted=false,pinned=true;
 const manager=new JobManager({cwd:root,herdr:{terminalId:null},privateBrokerPreflight:()=>{throw Error('fixture host unavailable')},workerLauncher:()=>{launches++;return {success:true,address:'t8'}}});
 const params={member:'qa',sessionId,task,timeout:'90',memberProfile:role};
 const transport={start:async()=>({}),onPrepared:()=>{submitted=true},onRejected:()=>{submitted=false},match:async()=>{reads++;return {matches:false}},
  post:async(_relay,value)=>{const {receipt}=privateTeamRequest({...params,task:value});
   const scope={...receipt,project:root,machine:null,targetNode:process.execPath,targetScript:join(root,'engine','lib','desktop-team-relay.js'),targetCli:join(root,'engine','bin','council.js')};
   return receive({scope,task:value},{manager,call:(m,a,o)=>callTeamMember(m,a,{...o,codexBinding:pinned?{}:null})});}};
 await assert.rejects(()=>submitPrivateTeam(params,transport),/broker.*unavailable/i);
 assert.equal(submitted,false);assert.equal(reads,0);assert.equal(launches,0);assert.equal(existsSync(join(root,'.agent_workspace',sessionId)),false);
 pinned=false;assert.equal(await submitPrivateTeam(params,transport),sessionId);assert.equal(launches,1);
});

test('invalid UTF-8 Team task leaves the form editable before reservation',async t=>{
 const root=mkdtempSync(join(tmpdir(),'council-utf8-refusal-')),old=process.cwd();t.after(()=>{process.chdir(old);rmSync(root,{recursive:true,force:true})});process.chdir(root);
 const role=new TeamStore(root).set({id:'qa',agent:'codex',role:'Verifier'}),sessionId='desktop-utf8-refusal';
 let launches=0,reads=0,submitted=false,pinned=true;
 const manager=new JobManager({cwd:root,herdr:{terminalId:null},privateBrokerPreflight:()=>assert.fail('invalid text must be rejected before broker check'),workerLauncher:()=>{launches++;return {success:true,address:'t8'}}});
 const params={member:'qa',sessionId,task:'bad \ud800 text',timeout:'90',memberProfile:role};
 const transport={start:async()=>({}),onPrepared:()=>{submitted=true},onRejected:()=>{submitted=false},match:async()=>{reads++;return {matches:false}},
  post:async(_relay,value)=>{const {receipt}=privateTeamRequest({...params,task:value});
   const scope={...receipt,project:root,machine:null,targetNode:process.execPath,targetScript:join(root,'engine','lib','desktop-team-relay.js'),targetCli:join(root,'engine','bin','council.js')};
   return receive({scope,task:value},{manager,call:(m,a,o)=>callTeamMember(m,a,{...o,codexBinding:pinned?{}:null})});}};
 await assert.rejects(()=>submitPrivateTeam(params,transport),/valid UTF-8/i);
 assert.equal(submitted,false);assert.equal(reads,0);assert.equal(launches,0);assert.equal(existsSync(join(root,'.agent_workspace',sessionId)),false);
 pinned=false;params.task='valid text';assert.equal(await submitPrivateTeam(params,transport),sessionId);assert.equal(launches,1);
});

for(const kind of ['broker','utf8','legacy'])test(`a returned ${kind} rejection cannot unlock an existing reservation`,async t=>{
 const root=mkdtempSync(join(tmpdir(),'council-returned-reservation-')),old=process.cwd();t.after(()=>{process.chdir(old);rmSync(root,{recursive:true,force:true})});process.chdir(root);
 const role=new TeamStore(root).set({id:'qa',agent:'codex',role:'Verifier'}),sessionId=`desktop-existing-${kind}`,task=kind==='utf8'?'bad \ud800 text':'fixture';
 let launches=0,submitted=false,reads=0;
 const manager=new JobManager({cwd:root,herdr:{terminalId:null},privateBrokerPreflight:()=>{throw Error('fixture unavailable')},workerLauncher:()=>{launches++;return {success:true,address:'t8'}}});
 mkdirSync(join(root,'.agent_workspace',sessionId),{recursive:true});
 if(kind==='legacy')writeFileSync(join(root,'.agent_workspace',sessionId,'session.json'),'{}');
 const params={member:'qa',sessionId,task,timeout:'90',memberProfile:role};
 await assert.rejects(()=>submitPrivateTeam(params,{start:async()=>({}),onPrepared:()=>{submitted=true},onRejected:()=>{submitted=false},match:async()=>{reads++;return {matches:false}},
  post:async()=>{const {receipt}=privateTeamRequest(params),scope={...receipt,project:root,machine:null,targetNode:process.execPath,targetScript:join(root,'engine','lib','desktop-team-relay.js'),targetCli:join(root,'engine','bin','council.js')};
   const result=await receive({scope,task},{manager,call:(m,a,o)=>callTeamMember(m,a,{...o,codexBinding:{}})});assert.equal(result.rejection,undefined);return result;}}),/do not resend/i);
 assert.equal(submitted,true);assert.equal(reads,1);assert.equal(launches,0);
});

test('an indeterminate reservation or a different returned session is not promoted to a refusal',async t=>{
 const root=mkdtempSync(join(tmpdir(),'council-indeterminate-')),old=process.cwd();t.after(()=>{process.chdir(old);rmSync(root,{recursive:true,force:true})});process.chdir(root);
 const role=new TeamStore(root).set({id:'qa',agent:'codex',role:'Verifier'}),task='fixture',sessionId='desktop-indeterminate';
 const manager=new JobManager({cwd:root,herdr:{terminalId:null}}),params={member:'qa',sessionId,task,timeout:'90',memberProfile:role};
 const {receipt}=privateTeamRequest(params),scope={...receipt,project:root,machine:null,targetNode:process.execPath,targetScript:join(root,'engine','lib','desktop-team-relay.js'),targetCli:join(root,'engine','bin','council.js')};
 const blocked=join(root,'not-a-directory');writeFileSync(blocked,'fixture');manager.workspace.baseDir=blocked;
 const failure={success:false,code:'private_broker_unavailable',error:'fixture refusal'};
 const unknown=await receive({scope,task},{manager,call:async()=>failure});assert.equal(unknown.rejection,undefined);assert.match(unknown.error,/original session/i);
 const other=await receive({scope,task},{manager,call:async()=>({...failure,sessionId:'other-session'})});assert.equal(other.rejection,undefined);assert.equal(other.sessionId,'other-session');
});

test('loopback Team relay authenticates once, freezes scope and reconciles by digest',async t=>{
 const root=mkdtempSync(join(tmpdir(),'council-relay-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const app=join(root,'app'),project=join(root,'project');mkdirSync(project);
 const install=spawnSync(process.execPath,[installer,'--app-home',app],{encoding:'utf8'});assert.equal(install.status,0,install.stderr);
 const script=join(app,'mods','council','engine','lib','desktop-team-relay.js'),role=new TeamStore(project).set({id:'qa',agent:'codex',role:'Verifier',permission:'read',instructions:'private-role-sentinel'});
 const alias=join(root,'app-alias');symlinkSync(app,alias,process.platform==='win32'?'junction':'dir');
 const aliased=join(alias,'mods','council','engine','lib','desktop-team-relay.js');
 const wrong=spawnSync(process.execPath,[aliased,'unknown'],{encoding:'utf8'});assert.equal(wrong.status,1);assert.match(wrong.stderr,/could not confirm/i);
 const stub=join(root,'stub.mjs');writeFileSync(stub,`import child from 'node:child_process';import{syncBuiltinESMExports}from'node:module';const original=child.spawnSync;child.spawnSync=(p,a,o)=>p==='hc'?{status:0,stdout:a[0]==='run'?'{"address":"t8"}':'[]',stderr:''}:original(p,a,o);syncBuiltinESMExports();`);
 const task='private-task-sentinel 漢',scope={member:'qa',sessionId:'desktop-relay-test',timeoutSec:90,taskSha256:hash(task),profileSha256:hash(JSON.stringify(role)),project,machine:null,targetNode:process.execPath,targetScript:script,targetCli:join(app,'mods','council','engine','bin','council.js')};
 const start=()=>{const r=spawnSync(process.execPath,[aliased,'start',JSON.stringify(scope)],{encoding:'utf8',timeout:10000,env:{...process.env,NODE_OPTIONS:`--import=${pathToFileURL(stub).href}`}});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout)};
 const relay=start(),url=`http://127.0.0.1:${relay.port}/`;assert.equal((await fetch(url,{method:'POST',body:JSON.stringify({task})})).status,403);
 const response=await fetch(url,{method:'POST',headers:{authorization:`Bearer ${relay.capability}`,'content-type':'application/json'},body:JSON.stringify({task})});
 const result=await response.json();assert.equal(result.success,true);assert.equal(result.sessionId,scope.sessionId);
 const base=join(project,'.agent_workspace'),job=JSON.parse(readFileSync(join(base,scope.sessionId,'job.json')));assert.equal(job.task,task);
 assert.equal(matchesDesktopTask(base,{...scope,mode:'delegate'}),true);assert.equal(matchesDesktopTask(base,{...scope,taskSha256:'0'.repeat(64),mode:'delegate'}),false);
 assert.equal(matchesDesktopTask(base,{...scope,profileSha256:'0'.repeat(64),mode:'delegate'}),false);assert.equal(matchesDesktopTask(base,{...scope,timeoutSec:91,mode:'delegate'}),false);
 await assert.rejects(fetch(url,{method:'POST',headers:{authorization:`Bearer ${relay.capability}`},body:JSON.stringify({task})}));
 scope.sessionId='desktop-relay-bad';scope.taskSha256=hash('other');const bad=start();const badResult=await fetch(`http://127.0.0.1:${bad.port}/`,{method:'POST',headers:{authorization:`Bearer ${bad.capability}`},body:JSON.stringify({task})});
 assert.equal(badResult.status,409);assert.equal(existsSync(join(base,scope.sessionId)),false);
});

test('relay expiry destroys an unfinished authenticated connection without invoking the receiver',async()=>{
 let calls=0;const scope={taskSha256:hash('fixture'),sessionId:'desktop-timeout'};
 const {server,ready}=await serve(scope,{ttlMs:250,announce:false,receiver:()=>{calls++}}),{port,capability}=await ready;
 const socket=createConnection({host:'127.0.0.1',port});const closed=once(socket,'close');await once(socket,'connect');
 socket.write(`POST / HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer ${capability}\r\nContent-Length: 100\r\n\r\n{`);
 await closed;assert.equal(calls,0);assert.equal(server.listening,false);
});

test('an authenticated body completed at expiry never reaches the receiver',async()=>{
 let calls=0,clock=1000,accept;const accepted=new Promise(resolve=>{accept=resolve});const task='fixture',scope={taskSha256:hash(task),sessionId:'desktop-expired-body'};
 const {server,ready}=await serve(scope,{ttlMs:5000,announce:false,now:()=>clock,onAccepted:accept,receiver:()=>{calls++}}),{port,capability}=await ready;
 const socket=createConnection({host:'127.0.0.1',port});await once(socket,'connect');let response='';socket.on('data',chunk=>{response+=chunk});const closed=once(socket,'end');
 const body=JSON.stringify({task});socket.write(`POST / HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer ${capability}\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body.slice(0,1)}`);
 await accepted;clock=6000;socket.write(body.slice(1));await closed;assert.match(response,/HTTP\/1\.1 409/);assert.equal(calls,0);assert.equal(server.listening,false);
});

test('receiver decodes split UTF-8 bytes once and accepts maximum escaped input',async()=>{
 const input={task:'漢'},bytes=Buffer.from(JSON.stringify(input)),offset=bytes.indexOf(Buffer.from('漢'));
 assert.deepEqual(await readPrivateRequest(Readable.from([bytes.subarray(0,offset+1),bytes.subarray(offset+1)])),input);
 const task='\u0001'.repeat(12000),serialized=Buffer.from(JSON.stringify({task}));assert.ok(serialized.length>72000);
 assert.equal((await readPrivateRequest(Readable.from([serialized]))).task,task);
 await assert.rejects(()=>readPrivateRequest(Readable.from([Buffer.alloc(262145)])),/too large/);
});

test('a role change after digest verification cannot start a worker',async t=>{
 const root=mkdtempSync(join(tmpdir(),'council-role-race-')),old=process.cwd();t.after(()=>{process.chdir(old);rmSync(root,{recursive:true,force:true})});process.chdir(root);
 const store=new TeamStore(root),profile=store.set({id:'qa',agent:'codex',role:'Verifier',permission:'read'}),task='fixture';let launches=0;
 const manager=new JobManager({cwd:root,workerLauncher:()=>{launches++;return {success:true}}});
 const scope={member:'qa',sessionId:'desktop-role-race',timeoutSec:7200,taskSha256:hash(task),profileSha256:hash(JSON.stringify(profile)),project:root,machine:null,targetNode:process.execPath,targetScript:join(root,'engine','lib','desktop-team-relay.js'),targetCli:join(root,'engine','bin','council.js')};
 const result=await receive({scope,task},{manager,beforeCall:()=>store.set({...profile,agent:'junie'})});assert.equal(result.rejection,'not_reserved');assert.equal(result.code,'team_profile_changed');assert.equal(launches,0);
});

test('an existing reservation cannot become a definite editable rejection',async t=>{
 const root=mkdtempSync(join(tmpdir(),'council-reserved-')),old=process.cwd();t.after(()=>{process.chdir(old);rmSync(root,{recursive:true,force:true})});process.chdir(root);
 const profile=new TeamStore(root).set({id:'qa',agent:'codex',role:'Verifier'}),task='fixture',manager=new JobManager({cwd:root});
 const scope={member:'qa',sessionId:'desktop-existing',timeoutSec:90,taskSha256:hash(task),profileSha256:hash(JSON.stringify(profile)),project:root,machine:null,targetNode:process.execPath,targetScript:join(root,'engine','lib','desktop-team-relay.js'),targetCli:join(root,'engine','bin','council.js')};
 mkdirSync(join(manager.workspace.baseDir,scope.sessionId),{recursive:true});new TeamStore(root).set({...profile,role:'Changed'});
 const result=await receive({scope,task},{manager});assert.equal(result.success,false);assert.equal(result.rejection,undefined);assert.match(result.error,/original session/i);
});

test('receiver preserves maximum escaped Team task and its original long deadline',async t=>{
 const root=mkdtempSync(join(tmpdir(),'council-long-task-')),old=process.cwd();t.after(()=>{process.chdir(old);rmSync(root,{recursive:true,force:true})});process.chdir(root);
 const profile=new TeamStore(root).set({id:'qa',agent:'junie',role:'Verifier',permission:'read'}),task='\u0001'.repeat(12000);let launches=0;
 const manager=new JobManager({cwd:root,workerLauncher:()=>{launches++;return {success:true,address:'t8'}}});
 const scope={member:'qa',sessionId:'desktop-long-task',timeoutSec:7200,taskSha256:hash(task),profileSha256:hash(JSON.stringify(profile)),project:root,machine:null,targetNode:process.execPath,targetScript:join(root,'engine','lib','desktop-team-relay.js'),targetCli:join(root,'engine','bin','council.js')};
 const result=await receive({scope,task},{manager});assert.equal(result.success,true);const job=JSON.parse(readFileSync(join(root,'.agent_workspace',scope.sessionId,'job.json')));
 assert.equal(job.task,task);assert.equal(job.timeoutSec,7200);assert.equal(launches,1);
});

test('a project-local Core executable is rejected before execution',t=>{
 const root=mkdtempSync(join(tmpdir(),'council-fake-hc-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const fake=join(root,process.platform==='win32'?'hc.exe':'hc');writeFileSync(fake,'fixture');let invoked=0;
 assert.throws(()=>resolveCoreCli(root,{searchPath:root,run:()=>{invoked++;return {status:0,stdout:'hc 0.1.21'}}}),/outside the project/);assert.equal(invoked,0);
});

test('manual policy changes after relay start fail closed before the receiver',async t=>{
 const root=mkdtempSync(join(tmpdir(),'council-manual-race-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const project=join(root,'project'),mod=join(root,'app','mods','council');mkdirSync(project);mkdirSync(mod,{recursive:true});
 const cli=fileURLToPath(new URL('../bin/council.js',import.meta.url)),script=fileURLToPath(new URL('../lib/desktop-team-relay.js',import.meta.url));
 const role=new TeamStore(project).set({id:'qa',agent:'codex',role:'Verifier'}),task='synthetic';
 writeFileSync(join(mod,'config.json'),JSON.stringify({node:process.execPath,cli}));
 const scope={member:'qa',sessionId:'desktop-manual-race',timeoutSec:90,taskSha256:hash(task),profileSha256:hash(JSON.stringify(role)),project,machine:null,targetNode:process.execPath,targetScript:script,targetCli:cli,modRoot:mod};
 const child=spawnSync(process.execPath,[script,'start',JSON.stringify(scope)],{encoding:'utf8',timeout:10000,env:{...process.env,HC_SESSION:'council-test-no-core'}});assert.equal(child.status,0,child.stderr);
 const relay=JSON.parse(child.stdout);writeFileSync(join(mod,'config.json'),JSON.stringify({node:process.execPath,cli,codexExecutable:'unexpected'}));
 const response=await fetch(`http://127.0.0.1:${relay.port}/`,{method:'POST',headers:{authorization:`Bearer ${relay.capability}`},body:JSON.stringify({task})});
 assert.equal(response.status,409);assert.equal(existsSync(join(project,'.agent_workspace',scope.sessionId)),false);
});

test('peer target must match its receipt-covered engine and stay outside the project',()=>{
 const script='/home/test/.config/herdr-app/mods/council/engine/lib/desktop-team-relay.js',config=JSON.stringify({node:'/opt/trusted/node'}),code='fixture engine code';
 const receipt=JSON.stringify({owner:'council-herdr/desktop/v1',files:{'config.json':hash(config),'engine/lib/desktop-team-relay.js':hash(code),'engine/bin/council.js':hash(code)}});
 const read=(_hc,_machine,path)=>path.endsWith('/config.json')?config:path.endsWith('/.council-install.json')?receipt:code;
 const options={resolveCore:()=>'/opt/trusted/hc',read},scope={machine:'peer',project:'/work/project',targetNode:'/opt/trusted/node',targetScript:script,targetCli:'/home/test/.config/herdr-app/mods/council/engine/bin/council.js'};
 assert.equal(verifyTarget(scope,10000,options),'/opt/trusted/hc');
 assert.throws(()=>verifyTarget({...scope,targetNode:'/opt/other/node'},10000,options),/does not match/);
 assert.throws(()=>verifyTarget({...scope,targetCli:'/opt/other/council.js'},10000,options),/does not match/);
 assert.throws(()=>verifyTarget({...scope,targetNode:'/work/project/node'},10000,options),/outside the project/);
 assert.throws(()=>verifyTarget({...scope,targetScript:'/work/project/engine/lib/desktop-team-relay.js'},10000,options),/outside the project/);
});
