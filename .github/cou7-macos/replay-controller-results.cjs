const fs = require('node:fs');
const assert = require('node:assert/strict');
const load = path => fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(JSON.parse);
const positive = load(process.argv[2]), negative = load(process.argv[3]);
const p = positive.find(x => x.stage === 'controller_summary');
const n = negative.find(x => x.stage === 'controller_summary');
assert.equal(p.ui, 'form_navigation_and_title_focus_sent');
assert.equal(p.workItemMutations, 0);
assert.equal(positive.filter(x => x.stage === 'actor_response' && x.gestureCount === 1).length, 3);
assert.equal(n.firstFailure, 'visual_plan_rejected');
assert.equal(n.workItemMutations, 0);
assert.equal(negative.filter(x => x.stage === 'actor_response' && x.gestureCount === 1).length, 0);
console.log(JSON.stringify({ sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46189212287',
  observed:'focus_cycle_lost_AX_tree', test:'synthetic_subprocesses_only',
  positive:'two_navigation_gestures_and_field_focus', negative:'missing_control_zero_gestures', workItemMutations:0,
  nativePersistentActor:'unverified_until_runner' }));
