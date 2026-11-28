const fs=require('node:fs'),assert=require('node:assert/strict');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return[JSON.parse(x)]}catch{return[]}});
const inputs=rows.filter(x=>x.stage==='native_input');
assert.ok(inputs.some(x=>x.pass===true));
assert.ok(inputs.some(x=>x.firstFailure==='key_postcondition_absent'&&x.eventPosted===true));
assert.ok(rows.some(x=>x.stage==='controller_summary'&&x.workItemMutations===0));
function model(events){let done=false,results=[];for(const event of events){if(done)continue;if(event==='changed_a'){done=true;results.push(true)}else if(event==='deadline'){done=true;results.push(false)}}return results;}
assert.deepEqual(model(['changed_a','deadline']),[true]);
assert.deepEqual(model(['deadline','changed_a']),[false]);
assert.deepEqual(model(['changed_a','changed_a']),[true]);
console.log(JSON.stringify({sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46193801426',
  observed:'owned_event_posted_but_fixed_readback_failed',model:'one_text_change_or_deadline_result',
  actualNotificationWait:'not_yet_tested',workItemMutations:0}));
