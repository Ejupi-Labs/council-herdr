const fs=require('node:fs'),assert=require('node:assert/strict');
function rows(path){return fs.readFileSync(path,'utf8').split('\n').flatMap(x=>{try{return [JSON.parse(x)]}catch{return []}})}
const before=rows(process.argv[2]), after=rows(process.argv[3]);
assert.equal(before.some(x=>x.stage==='native_clipboard_probe'),false);
assert.ok(before.some(x=>x.stage==='controller_summary'&&x.ui==='form_navigation_sent'&&x.workItemMutations===0));
assert.ok(after.some(x=>x.stage==='native_clipboard_probe'&&x.pass===false));
assert.ok(after.some(x=>x.stage==='native_input'&&x.eventPosted===true&&x.pass===false));
assert.ok(after.some(x=>x.stage==='controller_summary'&&x.workItemMutations===0));
console.log(JSON.stringify({successfulNavigationRun:46192806349,failedInputRun:46194179387,
  observedDifference:'auxiliary_clipboard_probe_precedes_actor',causality:'hypothesis_not_proven',next:'remove_auxiliary_probe',workItemMutations:0}));
