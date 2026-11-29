import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { basename, dirname, isAbsolute, join, relative, sep, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hostname } from 'node:os';

const owner = 'council-herdr/desktop/v1';
const message = 'Select a compatible local native Codex executable or clear the Codex selection in the Council installer.';
export function invalidPolicy() { return Object.assign(new Error(message), { code:'invalid_codex_executable' }); }
const digest = value => createHash('sha256').update(value).digest('hex');
function readManagedFile(path, limit) {
  const before=lstatSync(path);if(!before.isFile() || before.isSymbolicLink() || before.size>limit)throw Error();
  const fd=openSync(path,constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const opened=fstatSync(fd);
    if(!opened.isFile() || opened.size!==before.size || (before.ino && opened.ino && (before.ino!==opened.ino || before.dev!==opened.dev)))throw Error();
    const bytes=Buffer.allocUnsafe(opened.size+1);let total=0,n;
    while(total<bytes.length && (n=readSync(fd,bytes,total,bytes.length-total,null))>0)total+=n;
    const after=fstatSync(fd),current=lstatSync(path);
    if(total!==opened.size || total>limit || after.size!==opened.size || current.isSymbolicLink() ||
       (opened.ino && current.ino && (opened.ino!==current.ino || opened.dev!==current.dev)))throw Error();
    return bytes.subarray(0,total);
  } finally { closeSync(fd); }
}

// The lock belongs to the profile, not the replaceable mod directory. An
// abandoned lock fails closed and requires inspection; it is never stolen.
export function withInstallLock(appHome, action) {
  const path = join(realpathSync.native(appHome), '.council-codex-admission.lock');
  let fd;
  try { fd = openSync(path, 'wx', 0o600); } catch { throw invalidPolicy(); }
  try { writeFileSync(fd, randomUUID()); return action(); }
  finally { closeSync(fd); unlinkSync(path); }
}

export function validateCodexExecutable(input, project = null) {
  try {
    if (process.platform !== 'win32' || !['arm64','x64'].includes(process.arch) || typeof input !== 'string' ||
        !/^[A-Za-z]:[\\/]/.test(input) || !win32.isAbsolute(input) || /[\u0000-\u001f]/.test(input)) throw Error();
    const target = realpathSync.native(input);
    if (!/^[A-Za-z]:\\/.test(target) || basename(target).toLowerCase() !== 'codex.exe') throw Error();
    if (project) {
      const root = realpathSync.native(project).toLowerCase(), candidate = target.toLowerCase();
      const rel = relative(root, candidate);
      if (!rel || (!rel.startsWith('..'+sep) && rel !== '..' && !isAbsolute(rel))) throw Error();
    }
    const fd = openSync(target, constants.O_RDONLY);
    try {
      // A canonical name cannot reveal other hard-link names, including one
      // inside the project. Fail closed when there is more than one name.
      const before=fstatSync(fd); if (!before.isFile() || before.size < 256 || before.nlink !== 1) throw Error();
      const header=Buffer.alloc(Math.min(before.size, 1024*1024));
      if (readSync(fd,header,0,header.length,0)!==header.length || header.readUInt16LE(0)!==0x5a4d) throw Error();
      const p=header.readUInt32LE(0x3c), machine=process.arch==='arm64'?0xaa64:0x8664;
      if(p<64 || p>header.length-24 || header.readUInt32LE(p)!==0x4550 || header.readUInt16LE(p+4)!==machine || (header.readUInt16LE(p+22)&0x2002)!==2) throw Error();
      const sections=header.readUInt16LE(p+6), size=header.readUInt16LE(p+20), optional=p+24, table=optional+size, end=table+sections*40;
      if(sections<1 || sections>96 || size<112 || end>header.length || header.readUInt16LE(optional)!==0x20b || header.readUInt32LE(optional+108)>Math.floor((size-112)/8)) throw Error();
      const headerSize=header.readUInt32LE(optional+60); if(headerSize<end || headerSize>before.size) throw Error();
      for(let i=0;i<sections;i++){const entry=table+i*40, n=header.readUInt32LE(entry+16),off=header.readUInt32LE(entry+20);if(n && (off<headerSize || off>before.size || n>before.size-off))throw Error();}
      const hash=createHash('sha256'), chunk=Buffer.allocUnsafe(1024*1024);let position=0;
      while(position<before.size){const n=readSync(fd,chunk,0,Math.min(chunk.length,before.size-position),position);if(!n)throw Error();hash.update(chunk.subarray(0,n));position+=n;}
      const after=fstatSync(fd), current=statSync(target);
      if(after.nlink!==1 || current.nlink!==1 || before.size!==after.size || before.mtimeMs!==after.mtimeMs || before.size!==current.size || before.mtimeMs!==current.mtimeMs || (before.ino && current.ino && (before.ino!==current.ino || before.dev!==current.dev))) throw Error();
      return {path:target,sha256:hash.digest('hex')};
    } finally { closeSync(fd); }
  } catch { throw invalidPolicy(); }
}

// Source and npm CLI installs are not managed Desktop engine copies.
export function executingInstall() {
  const lib=dirname(fileURLToPath(import.meta.url)), engine=dirname(lib), mod=dirname(engine);
  if (basename(engine)!=='engine' || basename(mod)!=='council' || basename(dirname(mod))!=='mods') return null;
  return {mod,appHome:dirname(dirname(mod))};
}

// Load the broker script from this engine and verify the exact bytes covered by
// the installation receipt. The caller executes these bytes, not the path.
export function readBrokerScript() {
  const path=fileURLToPath(new URL('./private-handoff-broker.ps1',import.meta.url));
  const bytes=readManagedFile(path,65536), install=executingInstall();
  if(install) {
    const decode=new TextDecoder('utf-8',{fatal:true});
    const receipt=JSON.parse(decode.decode(readManagedFile(join(install.mod,'.council-install.json'),16*1024*1024)));
    if(receipt?.owner!==owner || receipt?.files?.['engine/lib/private-handoff-broker.ps1']!==digest(bytes))throw invalidPolicy();
  }
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}

export function readPolicy(install, project = null) {
  if (!install) return null;
  try {
    const configPath=join(install.mod,'config.json'), receiptPath=join(install.mod,'.council-install.json');
    const configBytes=readManagedFile(configPath,65536),receiptBytes=readManagedFile(receiptPath,16*1024*1024),decode=new TextDecoder('utf-8',{fatal:true});
    const receipt=JSON.parse(decode.decode(receiptBytes));
    const config=JSON.parse(decode.decode(configBytes));
    if(receipt?.owner!==owner || receipt?.files?.['config.json']!==digest(configBytes) || !config || typeof config!=='object' || Array.isArray(config))throw Error();
    const hasPath=Object.hasOwn(config,'codexExecutable'), hasRevision=Object.hasOwn(config,'codexSelectionRevision');
    if(!hasPath&&!hasRevision)return null;
    if(!hasPath||!hasRevision||typeof config.codexSelectionRevision!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(config.codexSelectionRevision))throw Error();
    return {install:realpathSync.native(install.mod),machine:digest(JSON.stringify([hostname(),process.platform,process.arch])),revision:config.codexSelectionRevision,...validateCodexExecutable(config.codexExecutable,project)};
  } catch { throw invalidPolicy(); }
}

export function assertPinned(install, pin, project) {
  const now=readPolicy(install,project);
  if(!now || JSON.stringify(now)!==JSON.stringify(pin))throw invalidPolicy();
  return now;
}
