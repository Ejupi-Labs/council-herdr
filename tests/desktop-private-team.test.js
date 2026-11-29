import test from 'node:test';
import assert from 'node:assert/strict';
import {submitPrivateTeam,privateTeamRequest} from '../herdr/mods/council/desktop-team-channel.js';

const task='synthetic-secret-漢-task',role='synthetic-private-role';
const params={member:'qa',sessionId:'desktop-private-test',task,timeout:'180',memberProfile:{id:'qa',agent:'codex',role:'Verifier',model:'',permission:'read',instructions:role,reportsTo:''}};
test('Desktop Team launch and lost acknowledgement reconcile only digests',async()=>{
 let starts=0,posts=0,receipt;
 const id=await submitPrivateTeam(params,{onPrepared:r=>receipt=r,start:async r=>{starts++;const raw=JSON.stringify(r);assert.equal(raw.includes(task),false);assert.equal(raw.includes(role),false);return {port:123,capability:'a'.repeat(64)}},
  post:async(_relay,value)=>{posts++;assert.equal(value,task);throw Error('lost acknowledgement')},
  match:async r=>{const raw=JSON.stringify(r);assert.equal(raw.includes(task),false);assert.equal(raw.includes(role),false);return {matches:true}}});
 assert.equal(id,params.sessionId);assert.equal(starts,1);assert.equal(posts,1);assert.match(receipt.taskSha256,/^[a-f0-9]{64}$/);assert.match(receipt.profileSha256,/^[a-f0-9]{64}$/);
});
test('Desktop retains a valid Team deadline beyond one hour',()=>{assert.equal(privateTeamRequest({...params,timeout:'7200'}).receipt.timeoutSec,7200)});
test('a digest mismatch never turns an uncertain Team call into success',async()=>{
 await assert.rejects(()=>submitPrivateTeam(params,{start:async()=>({port:123,capability:'a'.repeat(64)}),post:async()=>{throw Error('lost acknowledgement')},match:async()=>({matches:false})}),/do not resend/);
});
