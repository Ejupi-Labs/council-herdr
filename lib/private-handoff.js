import { spawn, spawnSync } from 'node:child_process';
import { createConnection } from 'node:net';
import { createInterface } from 'node:readline';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { lstatSync, realpathSync } from 'node:fs';
import { readBrokerScript } from './codex-policy.js';

const hash=value=>createHash('sha256').update(value).digest('hex');
const transcript=receipt=>JSON.stringify([receipt.sessionId,receipt.pid,receipt.createdMs,receipt.taskSha256,receipt.tokenSha256]);
const mac=(token,receipt)=>createHmac('sha256',token).update(transcript(receipt)).digest('hex');
const endpoint=name=>`\\\\.\\pipe\\${name}`;

function before(promise,deadline) {
  const remaining=deadline-Date.now();if(remaining<=0)return Promise.reject(Error('Private handoff deadline expired.'));
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Private handoff deadline expired.')),remaining)})]).finally(()=>clearTimeout(timer));
}
function lineReader(stream,limit) {
  let bytes=0;
  stream.on('error',()=>{});
  stream.on('data',chunk=>{bytes+=Buffer.byteLength(chunk);if(bytes>limit)stream.destroy(Error('Private handoff exceeds its size limit.'))});
  const lines=createInterface({input:stream,crlfDelay:Infinity})[Symbol.asyncIterator]();
  return async deadline=>{const value=await before(lines.next(),deadline);if(value.done)throw Error('Private handoff closed.');return value.value};
}

export function newPrivateHandoff() {
  const token=randomBytes(32).toString('hex');
  return {token,source:{kind:'team-call',pipe:`council-${randomUUID()}`,tokenSha256:hash(token),handoffState:'pending'}};
}

// This is a fixed OS-protected system location, never the project cwd or PATH.
// Nonstandard Windows roots fail closed until a trusted resolver is available.
export function resolveSystemBrokerHost({stat=lstatSync,realpath=realpathSync.native}={}) {
  const host='C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
  try {const info=stat(host);if(!info.isFile() || info.isSymbolicLink() || realpath(host).toLowerCase()!==host.toLowerCase())throw Error();return host;}
  catch {throw Error('The verified Windows system broker host is unavailable.');}
}
export function verifySystemBrokerHost({resolve=resolveSystemBrokerHost,run=spawnSync}={}) {
  const host=resolve();
  const result=run(host,['-NoProfile','-NonInteractive','-Command','exit 0'],{cwd:'C:\\Windows\\System32',windowsHide:true,timeout:5000,stdio:'ignore'});
  if(result.status!==0)throw Error('The verified Windows system broker host is unavailable.');
  return host;
}

export async function startPrivateBroker(source,deadline) {
  const host=resolveSystemBrokerHost();
  if(!/^council-[0-9a-f-]{36}$/.test(source.pipe ?? '') || !Number.isSafeInteger(deadline))throw Error('Private broker configuration is invalid.');
  const script=readBrokerScript();
  const encoded=Buffer.from(`& {\n${script}\n} '${source.pipe}' ${deadline}`,'utf16le').toString('base64');
  const process=spawn(host,['-NoProfile','-NonInteractive','-EncodedCommand',encoded],{cwd:'C:\\Windows\\System32',windowsHide:true,stdio:['pipe','pipe','ignore']});
  process.stdin.on('error',()=>{});process.on('error',()=>{});
  const next=lineReader(process.stdout,8192);
  try {if(await next(deadline)!=='BOUND')throw Error('Private broker did not bind.');}
  catch(error){process.kill();throw error}
  return {pid:process.pid,next,write:line=>process.stdin.write(line+'\n'),close:()=>{process.stdin.end();process.kill()}};
}

export async function sendPrivateHandoff({broker,source,token,task,sessionId,terminal,deadline,verifyPeer,verify}) {
  const receipt={sessionId,pid:terminal.pid,createdMs:terminal.created_ms,taskSha256:hash(task),tokenSha256:source.tokenSha256};
  try {
    broker.write(JSON.stringify({pid:terminal.pid,createdMs:terminal.created_ms,sessionId}));
    if(await broker.next(deadline)!=='CONFIGURED')throw Error('Private broker configuration was not confirmed.');
    const peer=JSON.parse(await broker.next(deadline));
    if(peer?.type!=='peer' || peer.sessionId!==sessionId || peer.pid!==terminal.pid || peer.createdMs!==terminal.created_ms || !await verifyPeer(peer) || Date.now()>=deadline)throw Error('The worker generation could not be verified.');
    broker.write(JSON.stringify({token,taskBase64:Buffer.from(task,'utf8').toString('base64')}));
    const ack=JSON.parse(await broker.next(deadline));
    if(JSON.stringify(ack)!==JSON.stringify({type:'ack',...receipt}))throw Error('Private worker receipt did not match.');
    if(!await verify(receipt) || Date.now()>=deadline)throw Error('The original worker could not be verified.');
    broker.write(JSON.stringify({type:'release',mac:mac(token,receipt)}));
    if(await broker.next(deadline)!=='RELEASED')throw Error('Private handoff release was not confirmed.');
    return receipt;
  } finally {broker.close()}
}

export async function receivePrivateHandoff({source,sessionId,pid,createdMs,deadline,accept}) {
  const socket=createConnection(endpoint(source.pipe));socket.on('error',()=>{});
  const closed=new Promise(resolve=>socket.once('close',resolve));
  const next=lineReader(socket,131072);
  try {
    socket.write(JSON.stringify({type:'hello',sessionId,pid,createdMs})+'\n');
    const offer=JSON.parse(await next(deadline));
    if(offer?.type!=='offer' || offer.sessionId!==sessionId || typeof offer.token!=='string' || hash(offer.token)!==source.tokenSha256 || typeof offer.taskBase64!=='string')throw Error('Private handoff offer is invalid.');
    const bytes=Buffer.from(offer.taskBase64,'base64');if(bytes.toString('base64')!==offer.taskBase64)throw Error('Invalid private handoff bytes.');
    const task=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
    const receipt={sessionId,pid,createdMs,taskSha256:hash(bytes),tokenSha256:source.tokenSha256};
    await accept(task,receipt);
    socket.write(JSON.stringify({type:'ack',...receipt})+'\n');
    const release=JSON.parse(await next(deadline)),expected=mac(offer.token,receipt);
    if(release?.type!=='release' || !/^[a-f0-9]{64}$/.test(release.mac ?? '') || !timingSafeEqual(Buffer.from(release.mac,'hex'),Buffer.from(expected,'hex')))throw Error('Private handoff release is invalid.');
    await before(closed,deadline);
    return task;
  } finally {socket.destroy()}
}
