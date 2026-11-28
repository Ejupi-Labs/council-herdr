const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{png,plan}=require('./visual-plan.cjs');
const path=require('node:path'),rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return[JSON.parse(x)]}catch{return[]}});
const closed=rows.find(x=>x.stage==='workspace_close_observation'),reopened=rows.find(x=>x.stage==='workspace_reopen_observation');
const window=rows.find(x=>x.stage==='reopened_window_observation'),delivery=rows.find(x=>x.stage==='delegation_delivery_verdict');
assert.equal(delivery.pass,true);assert.equal(closed.before,true);assert.equal(closed.after,false);assert.equal(reopened.present,true);
assert.equal(window.captured,true);assert.equal(window.workspaceTabObserved,true);
const dir=__dirname,templates={council:png(path.join(dir,'visual-council.png')),project:png(path.join(dir,'visual-project.png')),workItems:png(path.join(dir,'visual-work-items.png'))};
const view=plan(png(process.argv[3]),templates,0,25);assert.equal(view.matched,true);assert.deepEqual(view.point,[380,270]);
console.log(JSON.stringify({sourceRun:46201534591,sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[3])).digest('hex'),
 realDelivery:true,overlayPresentAbsentPresent:true,reopenedWorkspaceVisible:true,workItemsTargetMatched:true,actualReopenedItemNavigation:false}));
