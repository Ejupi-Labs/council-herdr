const fs = require('node:fs');
const assert = require('node:assert/strict');
const load = path => fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(JSON.parse);
const positive = load(process.argv[2]), negative = load(process.argv[3]), ocrMissing = load(process.argv[4]), criteriaMissing = load(process.argv[5]),
 roleUnselected = load(process.argv[6]), saveRejected = load(process.argv[7]), uncertain = load(process.argv[8]), detailMissing = load(process.argv[9]), actorMissing = load(process.argv[10]), replyLost = load(process.argv[11]),
 confirmRejected = load(process.argv[12]), confirmLost = load(process.argv[13]), deliveryUncertain = load(process.argv[14]), noCollector = load(process.argv[15]), queueMissing = load(process.argv[16]), handoffMissing = load(process.argv[17]), handoffCopyMissing=load(process.argv[18]), sessionCopyMissing=load(process.argv[19]), queueVisual=load(process.argv[20]);
const p = positive.find(x => x.stage === 'controller_summary');
const n = negative.find(x => x.stage === 'controller_summary');
assert.equal(p.ui, 'native_full_gate_verified');
assert.equal(p.workItemMutations, 1);
assert.equal(p.delegationAttempts,1);assert.equal(p.delegationGestures,1);
assert.equal(positive.filter(x => x.stage === 'actor_response' && x.gestureCount === 1).length, 16);
assert.equal(positive.find(x=>x.stage==='delegation_delivery_verdict').pass,true);
assert.equal(n.firstFailure, 'visual_plan_rejected');
assert.equal(n.workItemMutations, 0);
assert.equal(negative.filter(x => x.stage === 'actor_response' && x.gestureCount === 1).length, 0);
assert.equal(ocrMissing.find(x => x.stage === 'controller_summary').firstFailure, 'title_visible_readback_absent');
assert.equal(ocrMissing.find(x => x.stage === 'controller_summary').workItemMutations, 0);
assert.equal(ocrMissing.filter(x => x.stage === 'actor_response' && x.fixtureCharacters === 23).length, 1);
assert.equal(criteriaMissing.find(x => x.stage === 'controller_summary').firstFailure, 'criteria_visible_readback_absent');
assert.equal(criteriaMissing.filter(x => x.stage === 'actor_response' && x.control === 'Select role').length, 0);
assert.equal(roleUnselected.find(x => x.stage === 'controller_summary').firstFailure, 'pre_save_visual_readback_absent');
assert.equal(roleUnselected.filter(x => x.stage === 'actor_response' && x.control === 'Save work item').length, 0);
assert.equal(saveRejected.find(x => x.stage === 'controller_summary').workItemMutations, 0);
assert.equal(uncertain.find(x => x.stage === 'controller_summary').ui, 'save_outcome_unconfirmed');
assert.equal(uncertain.filter(x => x.stage === 'actor_response' && x.control === 'Save work item' && x.gestureCount === 1).length, 1);
assert.equal(detailMissing.find(x=>x.stage==='controller_summary').firstFailure,'created_detail_not_fully_observed');
assert.equal(detailMissing.filter(x=>x.stage==='actor_response'&&x.name==='Delegate'&&x.gestureCount===1).length,0);
assert.equal(actorMissing.find(x=>x.stage==='controller_summary').firstFailure,'actor_visible_readback_absent');
assert.equal(actorMissing.filter(x=>x.stage==='actor_response'&&x.name==='Confirm delegation'&&x.gestureCount===1).length,0);
assert.equal(replyLost.find(x=>x.stage==='created_readback').nativeGestureUnknown,true);
assert.equal(replyLost.find(x=>x.stage==='controller_summary').workItemMutations,null);
assert.equal(replyLost.find(x=>x.stage==='controller_summary').workItemMutationAttempts,1);
assert.equal(replyLost.filter(x=>x.stage==='actor_response'&&x.name==='Confirm delegation'&&x.gestureCount===1).length,0);
assert.equal(confirmRejected.find(x=>x.stage==='controller_summary').delegationAttempts,1);
assert.equal(confirmRejected.find(x=>x.stage==='controller_summary').delegationGestures,0);
assert.equal(confirmLost.find(x=>x.stage==='controller_summary').delegationAttempts,1);
assert.equal(confirmLost.find(x=>x.stage==='controller_summary').delegationGestures,null);
assert.equal(confirmLost.find(x=>x.stage==='controller_summary').ui,'workspace_reopened_item_unconfirmed');
assert.equal(deliveryUncertain.find(x=>x.stage==='controller_summary').ui,'delegation_outcome_unconfirmed');
assert.equal(deliveryUncertain.filter(x=>x.stage==='actor_response'&&x.control==='Confirm delegation'&&x.gestureCount===1).length,1);
assert.equal(noCollector.find(x=>x.stage==='controller_summary').delegationAttempts,0);
assert.equal(queueMissing.find(x=>x.stage==='controller_summary').firstFailure,'reopened_item_navigation_unconfirmed');
assert.equal(handoffMissing.find(x=>x.stage==='controller_summary').firstFailure,'reopened_handoff_control_unavailable');
assert.equal(handoffCopyMissing.find(x=>x.stage==='controller_summary').firstFailure,'handoff_content_unconfirmed');
assert.equal(sessionCopyMissing.find(x=>x.stage==='controller_summary').firstFailure,'linked_session_unconfirmed');
assert.equal(sessionCopyMissing.find(x=>x.stage==='controller_summary').delegationGestures,1);
assert.equal(positive.find(x=>x.stage==='reopened_handoff_comparison').exact,true);
assert.equal(positive.find(x=>x.stage==='linked_session_comparison').exact,true);
assert.equal(queueVisual.find(x=>x.stage==='controller_summary').ui,'native_full_gate_verified');
const closed=positive.find(x=>x.stage==='workspace_close_observation'),reopened=positive.find(x=>x.stage==='workspace_reopen_observation');
assert.equal(closed.before,true);assert.equal(closed.after,false);assert.equal(reopened.present,true);
console.log(JSON.stringify({ sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46189212287',
  observed:'focus_cycle_lost_AX_tree', test:'synthetic_subprocesses_only',
  positive:'one_simulated_save_confirmation_and_linked_handoff', negative:'rejected_lost_or_uncertain_never_retried', nativeSave:false,nativeDelivery:false,
  nativePersistentActor:'unverified_until_runner' }));
