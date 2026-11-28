const fs = require('node:fs');
const assert = require('node:assert/strict');
const load = path => fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(JSON.parse);
const positive = load(process.argv[2]), negative = load(process.argv[3]), ocrMissing = load(process.argv[4]);
const p = positive.find(x => x.stage === 'controller_summary');
const n = negative.find(x => x.stage === 'controller_summary');
assert.equal(p.ui, 'synthetic_title_verified');
assert.equal(p.workItemMutations, 0);
assert.equal(positive.filter(x => x.stage === 'actor_response' && x.gestureCount === 1).length, 3);
assert.equal(n.firstFailure, 'visual_plan_rejected');
assert.equal(n.workItemMutations, 0);
assert.equal(negative.filter(x => x.stage === 'actor_response' && x.gestureCount === 1).length, 0);
assert.equal(ocrMissing.find(x => x.stage === 'controller_summary').ui, 'synthetic_title_input_unverified');
assert.equal(ocrMissing.find(x => x.stage === 'controller_summary').workItemMutations, 0);
assert.equal(ocrMissing.filter(x => x.stage === 'actor_response' && x.fixtureCharacters === 23).length, 1);
console.log(JSON.stringify({ sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46189212287',
  observed:'focus_cycle_lost_AX_tree', test:'synthetic_subprocesses_only',
  positive:'two_navigation_gestures_fixture_title_and_simulated_OCR', negative:'missing_control_or_OCR', workItemMutations:0,
  nativePersistentActor:'unverified_until_runner' }));
