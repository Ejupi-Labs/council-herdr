import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { EventEmitter } from 'node:events';
import { armCreated } from './observe-created.mjs';
const exec=promisify(execFile),cli=resolve('bin/council.js'),node=process.execPath;
async function setup(){const p=realpathSync.native(mkdtempSync(join(tmpdir(),'cou7-watch-fixture-')));
 await exec(node,[cli,'team','set','verifier','--agent','junie','--role','macOS fixture','--permission','read'],{cwd:p});return p}
async function create(p,title){const input={id:'wi-synthetic',title,roleId:'verifier',criteria:['Name the first heading.','Give a concrete next action.']};
 await exec(node,[cli,'work-item','create','--input-json',JSON.stringify(input)],{cwd:p})}
const good=await setup(),one=await armCreated(good,node,cli,5000);await create(good,'macOS native checkpoint');const accepted=await one.result;
assert.equal(accepted.pass,true);assert.equal(accepted.id,'wi-synthetic');
await assert.rejects(()=>armCreated(good,node,cli,5000),/initial_items_not_empty/);
const wrong=await setup(),two=await armCreated(wrong,node,cli,5000);await create(wrong,'wrong');const rejected=await two.result;
assert.equal(rejected.pass,false);assert.equal(rejected.reason,'item_mismatch');
const empty=await setup(),three=await armCreated(empty,node,cli,300);const missing=await three.result;
assert.equal(missing.pass,false);assert.equal(missing.observation,'deadline');
const watched=await setup(),broken=new EventEmitter();broken.close=()=>{};
const four=await armCreated(watched,node,cli,1500,()=>broken);broken.emit('error',Error('fixture watcher failure'));
assert.equal(four.active(),true);await create(watched,'macOS native checkpoint');const recovered=await four.result;
assert.equal(recovered.pass,true);assert.equal(recovered.observation,'deadline');assert.equal(recovered.watcherFailed,true);
console.log(JSON.stringify({scope:'local_filesystem_and_CLI_fixture_not_UI',matchingDraft:true,wrongTitleRejected:true,missingDeadlineRejected:true,
 watcherFailureStillReconciled:true,observation:accepted.observation,saveGesture:false}));
