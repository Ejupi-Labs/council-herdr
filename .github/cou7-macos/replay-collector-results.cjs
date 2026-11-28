const fs = require('node:fs');
const assert = require('node:assert/strict');
const rows = path => fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(JSON.parse);
const positive = rows(process.argv[2]);
const negative = rows(process.argv[3]);
assert.ok(positive.findIndex(x=>x.stage==='collector_armed')>=0);
assert.ok(positive.findIndex(x=>x.stage==='collector_armed')<positive.findIndex(x=>x.stage==='delivery_observation'));
assert.equal(positive.find(x => x.stage === 'delivery_verdict').value.pass, true);
assert.equal(negative.find(x => x.stage === 'delivery_verdict').value.pass, false);
assert.equal(positive.find(x => x.stage === 'delivery_observation').value.assignmentCount, 1);
assert.equal(negative.find(x => x.stage === 'delivery_observation').value.assignmentCount, 2);
console.log(JSON.stringify({scope:'synthetic_process_fixtures_only', observerArmedBeforeDelivery:true, positive:'one_assignment_pass',
  negative:'duplicate_assignment_rejected', realCoreDelivery:'not_tested_by_this_replay'}));
