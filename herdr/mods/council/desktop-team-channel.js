import { createHash } from 'crypto';

const sha=value=>createHash('sha256').update(value).digest('hex');
export function teamProfileDigest(profile) {
  const p={id:profile.id,agent:profile.agent,role:profile.role,model:profile.model ?? '',permission:profile.permission ?? 'read',instructions:profile.instructions ?? '',reportsTo:profile.reportsTo ?? ''};
  return sha(JSON.stringify(p));
}
export function privateTeamRequest(params) {
  const task=typeof params.task==='string'?params.task.trim():'';
  const timeoutSec=Number(params.timeout);
  if(!task || task.length>12000 || !Number.isSafeInteger(timeoutSec) || timeoutSec<1 || !Number.isFinite(new Date(Date.now()+timeoutSec*1000).getTime()))throw Error('Enter a task and a valid deadline.');
  if(!params.memberProfile || params.memberProfile.id!==params.member)throw Error('Refresh the Team roster before calling this member.');
  return {task,receipt:{sessionId:params.sessionId,member:params.member,mode:'delegate',timeoutSec,taskSha256:sha(task),profileSha256:teamProfileDigest(params.memberProfile)}};
}
export async function submitPrivateTeam(params,{start,post,match,onPrepared,onRejected}) {
  const {task,receipt}=privateTeamRequest(params);
  // Starting a relay cannot reserve a job: only its authenticated POST can.
  const relay=await start(receipt);
  onPrepared?.(receipt);
  let reason='The launcher returned no acknowledgement.';
  try {
    const response=await post(relay,task);
    if(response?.success===true && response.sessionId===receipt.sessionId)return receipt.sessionId;
    const rejected={team_profile_changed:'The Team role changed. Refresh the roster before calling this member.',
      invalid_codex_executable:'The Codex selection is invalid. Inspect the Council installation.',
      private_broker_unavailable:'The verified Windows system broker host or installed broker is unavailable.',
      private_task_invalid_utf8:'The private Team task must be valid UTF-8 text.'};
    if(response?.success===false && response.sessionId===receipt.sessionId && response.rejection==='not_reserved' && rejected[response.code]) {
      onRejected?.();throw Object.assign(Error(rejected[response.code]),{definite:true});
    }
    reason='The original Team session could not be confirmed.';
  } catch(error) {if(error?.definite)throw error;reason='The original Team session could not be confirmed.';}
  try {if((await match(receipt))?.matches===true)return receipt.sessionId}catch{}
  throw Error(`${reason} Inspect session ${receipt.sessionId} in Delegations; do not resend this task.`);
}
