const fs=require('node:fs'),assert=require('node:assert/strict');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return [JSON.parse(x)]}catch{return []}});
const saves=rows.filter(x=>x.stage==='actor_response'&&x.control==='Save work item'&&x.gestureCount===1);
const created=rows.find(x=>x.stage==='created_readback'),detail=rows.find(x=>x.stage==='actor_response'&&x.inspection==='detail');
assert.equal(saves.length,1);assert.equal(created.pass,true);assert.equal(created.nativeGestureObserved,true);
const delegate=detail.controls.filter(x=>x.role==='AXButton'&&x.title==='Delegate');assert.equal(delegate.length,1);
assert.equal(delegate[0].enabled,true);assert.equal(delegate[0].pressSupported,true);
assert.equal(rows.find(x=>x.stage==='controller_summary').workItemMutations,1);
assert.equal(rows.some(x=>x.stage==='actor_response'&&x.name==='Delegate'&&x.gestureCount===1),false);
console.log(JSON.stringify({sourceRun:46198627295,nativeSaveGestures:1,readbackVerified:true,delegateAXUniqueEnabledPress:true,
 actualDelegateNavigation:false,actualConfirmation:false}));
