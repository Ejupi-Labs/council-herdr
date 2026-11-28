const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {png}=require('./visual-plan.cjs'),{plan,load}=require('./visual-input-plan.cjs');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return[JSON.parse(x)]}catch{return[]}});
const nav=rows.find(x=>x.stage==='actor_response'&&x.control==='New work item');
assert.equal(nav.gestureCount,1);assert.equal(nav.systemAXHitMatchesTargetTwice,true);
const f=png(process.argv[3]),n=png(process.argv[4]),templates=load(__dirname);
for(const [name,point] of [['Title field',[500,385]],['Criteria field',[500,505]],['Select role',[160,608]]]) {
  const a=plan(f,templates,0,0,name), b=plan(f,templates,200,100,name), bad=plan(n,templates,0,0,name);
  assert.equal(a.matched,true);assert.deepEqual(a.point,point);assert.deepEqual(b.point,[point[0]+200,point[1]+100]);
  assert.equal(bad.matched,false);assert.equal(bad.point,null);
}
assert.equal(plan(f,templates,0,0,'Save work item').matched,false);
console.log(JSON.stringify({sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46192806349',
  sourceArtifact:'removed_due_to_runner_path_in_screenshot',sourceFrameSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[3])).digest('hex'),
  observed:'form_and_unselected_role_visible',controls:'title_criteria_role',negative:'list_and_unauthorized_save',
  offsets:'zero_and_200_100',actualTypingOrSave:false}));
