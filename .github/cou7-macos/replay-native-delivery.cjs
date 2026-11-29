const fs=require('node:fs'),assert=require('node:assert/strict');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return[JSON.parse(x)]}catch{return[]}});
const created=rows.find(x=>x.stage==='created_readback'),armed=rows.findIndex(x=>x.stage==='collector_preconfirm'&&x.armed&&x.running);
const confirmations=rows.filter(x=>x.stage==='actor_response'&&x.control==='Confirm delegation'&&x.gestureCount===1);
const saves=rows.filter(x=>x.stage==='actor_response'&&x.control==='Save work item'&&x.gestureCount===1);
const confirmIndex=rows.findIndex(x=>x.stage==='actor_response'&&x.control==='Confirm delegation'&&x.gestureCount===1);
const record=rows.find(x=>x.stage==='collector_record'&&x.record?.stage==='delivery_observation')?.record.value;
assert.equal(created.pass,true);assert.equal(created.revision,1);assert.equal(saves.length,1);assert.equal(confirmations.length,1);assert.ok(armed>=0&&armed<confirmIndex);
assert.equal(record.id,created.id);assert.equal(record.revision,2);assert.equal(record.job.linked,true);assert.equal(record.job.deliveryState,'acknowledged');
assert.equal(record.job.outcome,'completed');assert.equal(record.assignmentCount,1);assert.equal(record.launchCount,1);
assert.deepEqual(record.events,['aligned','assignment','result']);assert.equal(record.expectedHeading,true);assert.equal(record.expectedNext,true);
assert.equal(record.participantBefore.address,record.job.address);assert.equal(record.participantBefore.turn,1);
assert.equal(record.participantWait.ended,true);assert.equal(record.participantWait.status,'done');assert.equal(record.participantWait.turn,2);
assert.equal(record.workerWait.ended,true);assert.equal(record.workerWait.reason,'exit');assert.equal(record.workerWait.exitCode,0);
assert.equal(record.fixturePidAliveAfterWorker,false);assert.equal(record.jobReadback.power,'off');
assert.equal(record.fixtureProcess.pathMatchesOwnedBinary,true);assert.equal(record.fixtureProcess.translated,false);assert.equal(record.fixtureProcess.sameUid,true);
assert.equal(rows.find(x=>x.stage==='delegation_delivery_verdict').pass,true);
console.log(JSON.stringify({sourceRun:46201223661,scope:'native_Core_and_installed_CLI_with_synthetic_receiver',
 oneSave:true,observerArmedBeforeOneConfirmation:true,oneAssignmentAcknowledged:true,expectedResult:true,
 participantTurnAdvanced:true,participantPidExitedAndPowerOff:true,workerExitZero:true,reopenNotTested:true}));
