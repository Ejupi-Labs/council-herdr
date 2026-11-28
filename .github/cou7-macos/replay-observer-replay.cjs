const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const rows = fs.readFileSync(process.argv[2], 'utf8').split('\n').flatMap(x => { try { return [JSON.parse(x)]; } catch { return []; } });
const observer = rows.find(x => x.stage === 'actor_observer');
const response = rows.find(x => x.stage === 'actor_response' && x.id === 1);
const verdict = rows.find(x => x.stage === 'controller_summary');
assert.equal(observer.subscriptions, 12);
assert.equal(response.eventCount, 0);
assert.equal(response.count, 0);
assert.equal(verdict.workItemMutations, 0);
const sha = path => crypto.createHash('sha256').update(fs.readFileSync(path)).digest('hex');
assert.equal(sha(process.argv[3]), sha(process.argv[4]));
console.log(JSON.stringify({ sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46190425350',
  observed:'zero_observer_events_and_missing_AX_control', internalFrameSha256:sha(process.argv[3]),
  limitation:'internal_frame_may_be_stale_native_window_capture_not_yet_tested', workItemMutations:0 }));
