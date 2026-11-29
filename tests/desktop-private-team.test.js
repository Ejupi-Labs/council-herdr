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
test('a start failure keeps its cause and never posts or marks the form submitted',async()=>{
 let prepared=0,posts=0,matches=0;
 await assert.rejects(()=>submitPrivateTeam(params,{onPrepared:()=>prepared++,start:async()=>{throw Error('Relay unavailable: install the compatible engine.')},post:async()=>posts++,match:async()=>matches++}),/Relay unavailable/);
 assert.deepEqual({prepared,posts,matches},{prepared:0,posts:0,matches:0});
});
test('a typed pre-reservation rejection restores an editable form without readback',async()=>{
 let submitted=false,matches=0;
 await assert.rejects(()=>submitPrivateTeam(params,{onPrepared:()=>{submitted=true},onRejected:()=>{submitted=false},start:async()=>({}),post:async()=>({success:false,sessionId:params.sessionId,rejection:'not_reserved',code:'team_profile_changed'}),match:async()=>matches++}),/role changed/i);
 assert.equal(submitted,false);assert.equal(matches,0);
});
test('an ambiguous rejection keeps the original session submitted and never posts again',async()=>{
 let receipt,posts=0,matches=0;
 await assert.rejects(()=>submitPrivateTeam(params,{onPrepared:r=>{receipt=r},start:async()=>({}),post:async()=>{posts++;return {success:false,sessionId:'other',error:'ambiguous'}},match:async()=>{matches++;return {matches:false}}}),/do not resend/);
 assert.equal(receipt.sessionId,params.sessionId);assert.equal(posts,1);assert.equal(matches,1);
});
for(const reply of [
 {success:false,sessionId:'other-session',rejection:'not_reserved',code:'private_broker_unavailable'},
 {success:false,sessionId:params.sessionId,rejection:'not_reserved',code:'unknown_code'},
 {success:false,sessionId:params.sessionId,code:'private_task_invalid_utf8'}
])test(`a mismatched or incomplete refusal remains uncertain: ${JSON.stringify(reply)}`,async()=>{
 let submitted=false,reads=0;
 await assert.rejects(()=>submitPrivateTeam(params,{start:async()=>({}),onPrepared:()=>{submitted=true},onRejected:()=>{submitted=false},post:async()=>reply,match:async()=>{reads++;return {matches:false}}}),/do not resend/i);
 assert.equal(submitted,true);assert.equal(reads,1);
});
