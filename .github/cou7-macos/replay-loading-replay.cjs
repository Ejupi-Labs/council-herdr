const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const rows = path => fs.readFileSync(path, 'utf8').split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
const loading = rows(process.argv[2]);
const later = rows(process.argv[3]);
const failure = loading.find(x => x.stage === 'actor_response' && x.id === 1);
const positive = later.filter(x => x.stage === 'owned_herdr_AX').at(-1).allowlistedLabels;
assert.equal(failure.count, 0);
assert.equal(failure.reason, 'control_unavailable_or_nonunique');
assert.equal(positive.filter(x => x.value === 'Work items' && x.role === 'AXRadioButton').length, 1);
const sha = crypto.createHash('sha256').update(fs.readFileSync(process.argv[4])).digest('hex');
assert.equal(sha, 'b9f1a962b30c17d263746e85337f184cf03527c1864dea212cb88647166836fd');
console.log(JSON.stringify({ sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46189933596',
  loadingFrameSha256:sha, observed:'control_absent_during_loading_later_present_in_separate_run',
  proposed:'bounded_event_driven_wait_then_one_deadline_readback', mutationActuallyEmitted:false,
  nativeObserver:'not_yet_tested' }));
