const fs = require('node:fs');
const assert = require('node:assert/strict');
const rows = fs.readFileSync(process.argv[2], 'utf8').split('\n').flatMap(x => { try { return [JSON.parse(x)]; } catch { return []; } });
const failure = rows.find(x => x.stage === 'actor_response' && x.reason === 'visual_hit_or_geometry_guard_failed');
const summary = rows.find(x => x.stage === 'controller_summary');
assert.equal(failure.topmostOwned, false);
assert.equal(failure.windowIdMatches, false);
assert.equal(summary.workItemMutations, 0);
const accepts = hits => hits.length > 0 && hits[0].owner === 'target' && hits[0].window === 'expected';
assert.equal(accepts([{owner:'target',window:'expected'}]), true);
assert.equal(accepts([{owner:'other',window:'other'},{owner:'target',window:'expected'}]), false);
assert.equal(accepts([{owner:'target',window:'other'}]), false);
assert.equal(accepts([]), false);
console.log(JSON.stringify({sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46191473876',
  observed:'visual_anchors_matched_top_hit_not_target',actualTopClass:'not_captured',
  model:'reject_other_window_and_missing_target',actualClickEmitted:false}));
