const assert = require('node:assert/strict');
const fs = require('node:fs');
const rows = fs.readFileSync(process.argv[2], 'utf8').split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
const precondition = rows.find(row => row.stage === 'ui_precondition');
const inspections = rows.filter(row => row.stage === 'owned_herdr_AX');
const labels = inspections.at(-1).allowlistedLabels;
const find = xs => xs.filter(x => x.attribute === 'AXTitle' && x.role === 'AXRadioButton' && x.value === 'Work items');
assert.equal(precondition.pass, true);
assert.equal(find(labels).length, 1);
assert.equal(find([]).length, 0);
assert.equal(find([...labels, ...find(labels)]).length, 2);
console.log(JSON.stringify({ sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46188706889',
  observed:'target_focus_and_unique_Work_items_AX_radio', negativeCases:'missing_and_duplicate',
  scope:'offline_selector_fixture', actionActuallyEmitted:false, nativeAction:'not_yet_tested' }));
