import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isAbsolute, resolve, dirname, basename, join, relative, sep, delimiter, win32, posix } from 'node:path';
import { realpathSync, statSync, lstatSync, readFileSync } from 'node:fs';
import { JobManager } from './jobs.js';
import { TeamStore } from '../herdr/mods/council/runtime/team.mjs';
import { callTeamMember } from './team.js';
import { executingInstall, withInstallLock } from './codex-policy.js';

const self=fileURLToPath(import.meta.url),sha=value=>createHash('sha256').update(value).digest('hex');
const digest=/^[a-f0-9]{64}$/;
const targetError=(code,message)=>Object.assign(new Error(message),{code});
function validate(scope) {
  if(!scope || typeof scope!=='object' || Array.isArray(scope) ||
     !/^[a-z][a-z0-9-]{0,31}$/.test(scope.member ?? '') || !/^[a-z][a-z0-9-]{0,79}$/.test(scope.sessionId ?? '') ||
     !Number.isSafeInteger(scope.timeoutSec) || scope.timeoutSec<1 || !Number.isFinite(new Date(Date.now()+scope.timeoutSec*1000).getTime()) ||
     !digest.test(scope.taskSha256 ?? '') || !digest.test(scope.profileSha256 ?? '') ||
     typeof scope.project!=='string' || !scope.project || typeof scope.targetNode!=='string' || !scope.targetNode ||
     typeof scope.targetScript!=='string' || !/[\\/]lib[\\/]desktop-team-relay\.js$/.test(scope.targetScript) ||
     typeof scope.targetCli!=='string' || !scope.targetCli ||
     !(scope.modRoot===undefined || typeof scope.modRoot==='string') ||
     !(scope.machine===null || (typeof scope.machine==='string' && /^[a-zA-Z0-9._-]{1,120}$/.test(scope.machine)))) throw Error('Invalid Team relay scope.');
  return {member:scope.member,sessionId:scope.sessionId,timeoutSec:scope.timeoutSec,taskSha256:scope.taskSha256,profileSha256:scope.profileSha256,
    project:scope.project,machine:scope.machine,targetNode:scope.targetNode,targetScript:scope.targetScript,targetCli:scope.targetCli,modRoot:scope.modRoot};
}
const profileDigest=p=>sha(JSON.stringify(p));
function inside(root,path,api) {const r=api.relative(root,path);return r==='' || (r!=='..'&&!r.startsWith('..'+api.sep)&&!api.isAbsolute(r));}
export function resolveCoreCli(project,{searchPath=process.env.PATH ?? '',run=spawnSync,timeout=5000}={}) {
  const projectRoot=(()=>{try{return realpathSync.native(project)}catch{return null}})();
  for(const dir of searchPath.split(delimiter)) {
    if(!isAbsolute(dir))continue;
    const candidate=join(dir,process.platform==='win32'?'hc.exe':'hc');let path;
    try{path=realpathSync.native(candidate);if(!statSync(path).isFile())continue}catch{continue}
    if(projectRoot && inside(projectRoot,path,{relative,sep,isAbsolute}))throw Error('Core CLI must be outside the project.');
    const result=run(path,['--version'],{cwd:dirname(path),encoding:'utf8',timeout:Math.min(5000,timeout),windowsHide:true});
    if(result.status!==0 || !/^hc\s+\d+\.\d+\.\d+/.test(result.stdout ?? ''))throw Error('Core CLI could not be verified.');
    return path;
  }
  throw Error('Core CLI is unavailable.');
}
function readPeerFile(hc,machine,path,budgetMs) {
  const r=spawnSync(hc,['file','read','--json','--on',machine,'--',path],{cwd:dirname(hc),encoding:'utf8',timeout:budgetMs,windowsHide:true,maxBuffer:1048576});
  if(r.status!==0)throw Error('Peer installation cannot be verified.');
  const value=JSON.parse(r.stdout);if(typeof value.text!=='string' || Buffer.byteLength(value.text)>524288)throw Error('Invalid peer installation record.');return value.text;
}
function manualAppHome(scope, expectedCli) {
  if(executingInstall() || typeof scope.modRoot!=='string')throw targetError('manual_unverified','The manual Council installation cannot be verified.');
  const mod=realpathSync.native(scope.modRoot),mods=dirname(mod),appHome=dirname(mods);
  if(basename(mod).toLowerCase()!=='council' || basename(mods).toLowerCase()!=='mods')throw targetError('manual_unverified','The manual Council installation cannot be verified.');
  try { lstatSync(join(mod,'.council-install.json')); throw targetError('managed_mismatch','Managed installation requires its own engine.'); }
  catch(error) { if(error.code!=='ENOENT')throw error; }
  const config=JSON.parse(readFileSync(join(mod,'config.json'),'utf8'));
  if(!config || typeof config!=='object' || Array.isArray(config) || Object.keys(config).some(key=>!['node','cli'].includes(key)) ||
     typeof config.cli!=='string' || !isAbsolute(config.cli) || (config.node!==undefined && (typeof config.node!=='string' || !config.node)))throw targetError('manual_unverified','The manual Council installation cannot be verified.');
  const eq=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
  if(!eq(realpathSync.native(config.cli),expectedCli))throw targetError('engine_mismatch','The configured Council CLI changed.');
  const node=config.node ?? 'node';
  if(node!=='node' && !eq(realpathSync.native(node),realpathSync.native(process.execPath)))throw targetError('engine_mismatch','The configured Node executable changed.');
  return appHome;
}
export function verifyTarget(scope,budgetMs,{resolveCore=resolveCoreCli,read=readPeerFile}={}) {
  if(scope.machine===null) {
    const project=realpathSync.native(scope.project),node=realpathSync.native(scope.targetNode==='node'?process.execPath:scope.targetNode),script=realpathSync.native(scope.targetScript),cli=realpathSync.native(scope.targetCli),expectedNode=realpathSync.native(process.execPath),expectedScript=realpathSync.native(self),expectedCli=realpathSync.native(join(dirname(dirname(self)),'bin','council.js'));
    const eq=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
    if(!eq(node,expectedNode) || !eq(script,expectedScript) || !eq(cli,expectedCli) || inside(project,node,{relative,sep,isAbsolute}) || inside(project,script,{relative,sep,isAbsolute}))throw targetError('engine_mismatch','Team engine does not match the installed engine.');
    if(!executingInstall())manualAppHome(scope,expectedCli);
    return null;
  }
  const hc=resolveCore(scope.project,{timeout:budgetMs}),api=/^[A-Za-z]:[\\/]/.test(scope.targetScript)?win32:posix;
  const script=api.normalize(scope.targetScript),project=api.normalize(scope.project),node=api.normalize(scope.targetNode),cli=api.normalize(scope.targetCli);
  if(!api.isAbsolute(script)||!api.isAbsolute(project)||!api.isAbsolute(node)||!api.isAbsolute(cli))throw Error('Peer engine paths must be absolute.');
  const fold=x=>api===win32?x.toLowerCase():x,root=api.dirname(api.dirname(api.dirname(script)));
  if(inside(fold(project),fold(root),api)||inside(fold(project),fold(node),api))throw Error('Peer engine must be outside the project.');
  const expectedCli=api.join(root,'engine','bin','council.js');
  if(fold(cli)!==fold(expectedCli))throw targetError('engine_mismatch','Peer engine does not match its managed installation.');
  const started=Date.now(),left=()=>Math.max(1,budgetMs-(Date.now()-started));
  const configText=read(hc,scope.machine,api.join(root,'config.json'),left()),receiptText=read(hc,scope.machine,api.join(root,'.council-install.json'),left());
  const config=JSON.parse(configText),receipt=JSON.parse(receiptText),scriptText=read(hc,scope.machine,script,left()),cliText=read(hc,scope.machine,cli,left());
  if(receipt?.owner!=='council-herdr/desktop/v1' || receipt?.files?.['config.json']!==sha(configText) || receipt?.files?.['engine/lib/desktop-team-relay.js']!==sha(scriptText) ||
     receipt?.files?.['engine/bin/council.js']!==sha(cliText) || fold(cli)!==fold(expectedCli) || (config.cli && fold(api.normalize(config.cli))!==fold(cli)) ||
     typeof config.node!=='string' || fold(api.normalize(config.node))!==fold(node) || Date.now()-started>=budgetMs)throw targetError('engine_mismatch','Peer engine does not match its managed installation.');
  return hc;
}
export async function receive(input,{beforeCall=()=>{},manager,call=callTeamMember}={}) {
  const {scope,task}=input ?? {};const selected=validate(scope);
  if(typeof task!=='string' || !task.trim() || task.length>12000 || sha(task)!==selected.taskSha256)throw Error('The Team task does not match its saved digest.');
  const actual=realpathSync.native(process.cwd()),requested=realpathSync.native(selected.project);
  const jobManager=manager ?? new JobManager({cwd:actual});
  const rejectBeforeReservation=(code,error)=>{
    let base;
    try {
      base=lstatSync(jobManager.workspace.baseDir);
      if(base.isDirectory())lstatSync(join(jobManager.workspace.baseDir,selected.sessionId));
    } catch(problem) {
      if(problem.code==='ENOENT' && base?.isDirectory()) {
        try {
          const after=lstatSync(jobManager.workspace.baseDir);
          if(after.isDirectory() && base.ino && after.ino && base.dev===after.dev && base.ino===after.ino)return {success:false,sessionId:selected.sessionId,rejection:'not_reserved',code,...(error?{error}:{})};
        } catch {}
      }
    }
    return {success:false,sessionId:selected.sessionId,error:'Inspect the original session.'};
  };
  if(!isAbsolute(actual) || (process.platform==='win32' ? actual.toLowerCase()!==requested.toLowerCase() : actual!==requested))return {success:false,sessionId:selected.sessionId,error:'Inspect the original session.'};
  const current=new TeamStore(process.cwd()).readMembers().members.get(selected.member);
  if(!current || profileDigest(current)!==selected.profileSha256)return rejectBeforeReservation('team_profile_changed');
  await beforeCall();
  try {
    const result=await call(jobManager,{member:selected.member,sessionId:selected.sessionId,task,timeoutSec:selected.timeoutSec},{teamSnapshot:current});
    if(result?.success===false && (result.sessionId===undefined || result.sessionId===selected.sessionId) && ['private_broker_unavailable','private_task_invalid_utf8'].includes(result.code))return rejectBeforeReservation(result.code,result.error);
    return result;
  }
  catch(error) {
    if(['team_profile_changed','invalid_codex_executable'].includes(error?.code))return rejectBeforeReservation(error.code);
    throw error;
  }
}
export async function readPrivateRequest(stream) {
  let chunks=[],size=0;for await(const chunk of stream){const bytes=Buffer.from(chunk);size+=bytes.length;if(size>262144)throw Error('Team input is too large.');chunks.push(bytes)}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(Buffer.concat(chunks)));
}
function runReceiver(scope,task,budgetMs) {
  if(budgetMs<=0)throw Error('The Team relay deadline expired.');
  if(scope.machine===null && !executingInstall()) {
    const appHome=manualAppHome(scope,realpathSync.native(join(dirname(dirname(self)),'bin','council.js')));
    return withInstallLock(appHome,()=>runVerifiedReceiver(scope,task,budgetMs));
  }
  return runVerifiedReceiver(scope,task,budgetMs);
}
function runVerifiedReceiver(scope,task,budgetMs) {
  const started=Date.now(),hc=verifyTarget(scope,budgetMs);budgetMs-=Date.now()-started;if(budgetMs<=0)throw Error('The Team relay deadline expired.');
  const payload=JSON.stringify({scope,task});
  if(scope.machine===null) {
    const result=spawnSync(process.execPath,[scope.targetScript,'receive'],{cwd:scope.project,input:payload,encoding:'utf8',timeout:budgetMs,windowsHide:true,maxBuffer:1048576});
    if(result.status!==0)throw Error('The Team receiver did not confirm the original session.');
    return JSON.parse(result.stdout);
  }
  const args=['exec','--json','-i','--on',scope.machine,'--cwd',scope.project,'--timeout',String(Math.max(1,Math.ceil(budgetMs/1000))),'--',scope.targetNode,scope.targetScript,'receive'];
  const result=spawnSync(hc,args,{cwd:dirname(hc),input:payload,encoding:'utf8',timeout:budgetMs,windowsHide:true,maxBuffer:1048576});
  if(result.status!==0)throw Error('The peer Team receiver did not confirm the original session.');
  const envelope=JSON.parse(result.stdout);if(envelope.code!==0 || envelope.timed_out || envelope.truncated)throw Error('The peer Team receiver did not confirm the original session.');
  return JSON.parse(Buffer.from(envelope.stdout,'base64').toString('utf8'));
}
export async function serve(scope,{ttlMs=30000,receiver=runReceiver,announce=true,now=Date.now,onAccepted=()=>{}}={}) {
  const cap=randomBytes(32).toString('hex'),deadline=now()+ttlMs;let consumed=false;const sockets=new Set();
  const server=createServer((req,res)=>{
    const incoming=typeof req.headers.authorization==='string'?req.headers.authorization:'',expected=`Bearer ${cap}`,a=Buffer.from(incoming),b=Buffer.from(expected);
    if(req.method!=='POST' || req.url!=='/' || a.length!==b.length || !timingSafeEqual(a,b) || consumed || now()>=deadline){res.writeHead(403).end();return;}
    consumed=true;onAccepted();let chunks=[],size=0;req.on('data',chunk=>{size+=chunk.length;if(size>262144){req.destroy();return}chunks.push(chunk)});
    req.on('end',()=>{try{const body=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(Buffer.concat(chunks)));if(!body || Object.keys(body).join(',')!=='task' || typeof body.task!=='string' || sha(body.task)!==scope.taskSha256)throw Error('Task digest mismatch.');
      const remaining=deadline-now();if(remaining<=0)throw Error('The Team relay deadline expired.');
      const reply=receiver(scope,body.task,remaining);res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(reply));
    }catch{res.writeHead(409,{'content-type':'application/json'});res.end(JSON.stringify({success:false,sessionId:scope.sessionId,error:'The original Team session could not be confirmed.'}));}finally{server.close()}});
    req.on('error',()=>server.close());req.on('close',()=>{if(!req.complete)server.close()});
  });
  server.on('connection',socket=>{sockets.add(socket);socket.once('close',()=>sockets.delete(socket))});
  const ready=new Promise(resolve=>server.listen(0,'127.0.0.1',()=>{const info={port:server.address().port,capability:cap};if(announce)console.log(JSON.stringify(info));resolve(info)}));
  setTimeout(()=>{for(const socket of sockets)socket.destroy();server.close()},Math.max(1,deadline-now())).unref();
  return {server,ready,capability:cap};
}
async function start(scope) {
  verifyTarget(scope,5000);
  const child=spawn(process.execPath,[self,'serve',JSON.stringify(scope)],{detached:true,windowsHide:true,stdio:['ignore','pipe','ignore']});
  let buffer='';return await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill();reject(Error('The Team relay could not start.'))},5000);
    child.once('error',()=>{clearTimeout(timer);reject(Error('The Team relay could not start.'))});
    child.stdout.on('data',data=>{buffer+=data;if(buffer.length>2048){child.kill();clearTimeout(timer);reject(Error('Invalid Team relay response.'));return}if(buffer.includes('\n')){try{const result=JSON.parse(buffer.split('\n')[0]);clearTimeout(timer);child.stdout.destroy();child.unref();resolve(result)}catch{child.kill();clearTimeout(timer);reject(Error('Invalid Team relay response.'))}}});
    child.once('exit',()=>{clearTimeout(timer);reject(Error('The Team relay closed before it was ready.'))});});
}
let invoked=false;
try { invoked=!!process.argv[1] && realpathSync.native(resolve(process.argv[1]))===realpathSync.native(self); } catch {}
if(invoked) {
  const mode=process.argv[2];
  try {
    let result;
    if(mode==='start')result=await start(validate(JSON.parse(process.argv[3])));
    else if(mode==='serve'){await serve(validate(JSON.parse(process.argv[3])));result=null;}
    else if(mode==='receive')result=await receive(await readPrivateRequest(process.stdin));
    else throw Error('Unknown Team relay operation.');
    if(result!==null)console.log(JSON.stringify(result));
  } catch(error) {
    if(mode==='start')console.log(JSON.stringify({success:false,phase:'pre_post',code:['manual_unverified','managed_mismatch','engine_mismatch','ENOENT'].includes(error?.code)?error.code:'unavailable'}));
    else process.stderr.write('The Team relay could not confirm the original session.\n');
    process.exitCode=1;
  }
}
