import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { newPrivateHandoff, startPrivateBroker, sendPrivateHandoff, receivePrivateHandoff, resolveSystemBrokerHost, verifySystemBrokerHost } from '../lib/private-handoff.js';

test('unavailable system broker host fails closed without consulting PATH',()=>{
 assert.throws(()=>resolveSystemBrokerHost({stat:()=>{throw Error('missing')},realpath:()=>{throw Error('unexpected')}}),/system broker host is unavailable/);
 assert.throws(()=>resolveSystemBrokerHost({stat:()=>({isFile:()=>true,isSymbolicLink:()=>false}),realpath:()=>String.raw`C:\project\powershell.exe`}),/system broker host is unavailable/);
 assert.throws(()=>verifySystemBrokerHost({resolve:()=>String.raw`C:\Windows\System32\powershell.exe`,run:()=>({status:null})}),/system broker host is unavailable/);
});

test('private pipe binds a receipt and closes after release',{skip:process.platform!=='win32'},async()=>{
 for(const text of ['2026-11-29T10:00:00.000Z 漢ü 🐈','\uFEFFcouncil']){
  const {token,source}=newPrivateHandoff(),deadline=Date.now()+30000,broker=await startPrivateBroker(source,deadline),bytes=Buffer.from(text,'utf8'),digest=createHash('sha256').update(bytes).digest('hex');
  let accepted=false;const receiptPromise=receivePrivateHandoff({source,sessionId:'team-test',pid:process.pid,createdMs:7,deadline,
   accept:async(task,receipt)=>{assert.equal(task,text);assert.deepEqual(Buffer.from(task,'utf8'),bytes);assert.equal(receipt.taskSha256,digest);assert.equal(receipt.sessionId,'team-test');accepted=true}});
  const receipt=await sendPrivateHandoff({broker,source,token,task:text,sessionId:'team-test',terminal:{pid:process.pid,created_ms:7},deadline,verifyPeer:()=>true,verify:r=>accepted&&r.pid===process.pid});
  assert.equal(await receiptPromise,text);assert.equal(receipt.taskSha256,digest);assert.equal(receipt.pid,process.pid);
 }
});

test('foreign process is rejected before receiving payload bytes',{skip:process.platform!=='win32',timeout:15000},async t=>{
 const {token,source}=newPrivateHandoff(),deadline=Date.now()+10000,broker=await startPrivateBroker(source,deadline);
 const script=`const n=require('node:net');let count=0;const c=n.connect(process.argv[1]);c.on('connect',()=>process.stdout.write('connected\\n'));c.on('data',x=>count+=x.length);c.on('close',()=>process.stdout.write('bytes='+count+'\\n'));c.on('error',()=>{});`;
 const peer=spawn(process.execPath,['-e',script,`\\\\.\\pipe\\${source.pipe}`],{windowsHide:true,stdio:['ignore','pipe','ignore']});t.after(()=>peer.kill());
 let output='';const connected=new Promise(resolve=>peer.stdout.on('data',x=>{output+=x; if(output.includes('connected'))resolve()}));
 const exited=new Promise(resolve=>peer.once('exit',resolve));await connected;
 const sender=sendPrivateHandoff({broker,source,token,task:'private-foreign-test',sessionId:'team-test',terminal:{pid:process.pid,created_ms:7},deadline,verifyPeer:()=>true,verify:()=>true});
 await exited;assert.match(output,/bytes=0/);
 const received=receivePrivateHandoff({source,sessionId:'team-test',pid:process.pid,createdMs:7,deadline,accept:async()=>{}});
 assert.equal(await received,'private-foreign-test');assert.equal((await sender).pid,process.pid);
});

test('session mismatch, untrusted endpoint and failed acknowledgement do not release a handoff',{skip:process.platform!=='win32',timeout:20000},async()=>{
 for(const mode of ['session','generation','token','ack-error','release-error']){
  const {token,source}=newPrivateHandoff(),deadline=Date.now()+4000,broker=await startPrivateBroker(source,deadline);let accepted=false;
  const workerSource=mode==='token'?{...source,tokenSha256:'0'.repeat(64)}:source;
  const receiver=receivePrivateHandoff({source:workerSource,sessionId:mode==='session'?'wrong-session':'team-test',pid:process.pid,createdMs:7,deadline,
   accept:async()=>{accepted=true;if(mode==='ack-error')throw Error('injected acknowledgement failure')}});
  const sender=sendPrivateHandoff({broker,source,token,task:'private-failure-test',sessionId:'team-test',terminal:{pid:process.pid,created_ms:7},deadline,
   verifyPeer:()=>mode!=='generation',verify:()=>{if(mode==='release-error')broker.close();return true}});
  const [got,sent]=await Promise.allSettled([receiver,sender]);assert.equal(got.status,'rejected',mode);assert.equal(sent.status,'rejected',mode);
  if(mode==='session'||mode==='generation'||mode==='token')assert.equal(accepted,false,mode);
 }
});

test('an orphaned broker exits at its original deadline while waiting for a peer',{skip:process.platform!=='win32',timeout:12000},async t=>{
 const moduleUrl=new URL('../lib/private-handoff.js',import.meta.url).href;
 const script=`import {newPrivateHandoff,startPrivateBroker} from ${JSON.stringify(moduleUrl)};const {source}=newPrivateHandoff(),deadline=Date.now()+4000,b=await startPrivateBroker(source,deadline);b.write(JSON.stringify({pid:process.pid,createdMs:7,sessionId:'fixture'}));if(await b.next(deadline)!=='CONFIGURED')process.exit(2);console.log(b.pid);process.stdin.resume();`;
 const caller=spawn(process.execPath,['--input-type=module','-e',script],{windowsHide:true,stdio:['pipe','pipe','ignore']});t.after(()=>caller.kill());
 const pid=await new Promise((resolve,reject)=>{caller.stdout.once('data',x=>resolve(Number(String(x).trim())));caller.once('error',reject)});assert.ok(Number.isSafeInteger(pid)&&pid>0);
 caller.kill();await new Promise(resolve=>caller.once('exit',resolve));
 const host=resolveSystemBrokerHost(),command=`try { Wait-Process -Id ${pid} -Timeout 8 -ErrorAction Stop } catch { if (Get-Process -Id ${pid} -ErrorAction SilentlyContinue) { exit 1 } }`;
 const waited=spawnSync(host,['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,encoding:'utf8',timeout:10000});assert.equal(waited.status,0,waited.stderr);
});

test('broker watchdog expires even if its caller remains alive',{skip:process.platform!=='win32',timeout:12000},async t=>{
 const {source}=newPrivateHandoff(),deadline=Date.now()+3000,broker=await startPrivateBroker(source,deadline);t.after(()=>broker.close());
 broker.write(JSON.stringify({pid:process.pid,createdMs:7,sessionId:'fixture'}));assert.equal(await broker.next(deadline),'CONFIGURED');
 assert.doesNotThrow(()=>process.kill(broker.pid,0));
 const command=`try { Wait-Process -Id ${broker.pid} -Timeout 8 -ErrorAction Stop } catch { if (Get-Process -Id ${broker.pid} -ErrorAction SilentlyContinue) { exit 1 } }`;
 const waited=spawnSync(resolveSystemBrokerHost(),['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,encoding:'utf8',timeout:10000});
 assert.equal(waited.status,0,waited.stderr);assert.ok(Date.now()>=deadline-200);
});
