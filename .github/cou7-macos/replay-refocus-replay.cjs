const assert = require('node:assert/strict');
const fs = require('node:fs');
const rows = fs.readFileSync(process.argv[2], 'utf8').split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
const snapshots = rows.filter(x => x.stage === 'owned_herdr_AX');
const before = snapshots.at(-1).allowlistedLabels;
const result = rows.find(x => x.stage === 'native_navigation');
const count = list => list.filter(x => x.value === 'Work items' && x.role === 'AXRadioButton').length;
assert.equal(count(before), 1);
assert.equal(result.count, 0);
assert.equal(result.firstFailure, 'work_items_control_not_unique');
// Model the observed difference without attributing its unobserved cause.
const staleRoot = [];
const reacquiredRoot = before;
assert.equal(count(staleRoot), 0);
assert.equal(count(reacquiredRoot), 1);
assert.equal(count([...reacquiredRoot, ...reacquiredRoot]), 2);
console.log(JSON.stringify({ sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46188985170',
  observed:'one_control_before_focus_zero_in_actor', cause:'unresolved', actionActuallyEmitted:false,
  model:'reacquire_then_require_exactly_one', modelCases:'stale_fresh_duplicate', nativeResult:'not_yet_tested' }));
