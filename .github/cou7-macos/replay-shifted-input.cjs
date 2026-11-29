const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {png}=require('./visual-plan.cjs'),{plan,load}=require('./visual-input-plan.cjs'),t=load(__dirname);
const old=png(process.argv[2]),shifted=png(process.argv[3]),negative=png(process.argv[4]);
for(const [frame,shift] of [[old,0],[shifted,39]])for(const [name,p] of [['Title field',[500,385]],['Criteria field',[500,505]],['Select role',[160,608]]]){
 const a=plan(frame,t,0,0,name),b=plan(frame,t,200,100,name);assert.equal(a.matched,true);assert.deepEqual(a.point,[p[0],p[1]+shift]);
 assert.deepEqual(b.point,[p[0]+200,p[1]+shift+100]);assert.equal(plan(negative,t,0,0,name).matched,false)
}
assert.equal(plan(shifted,t,0,0,'Save work item').matched,false);
console.log(JSON.stringify({sourceRun:46194888371,sourceArtifact:'removed_due_to_incorrect_redaction_claim',
 sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[3])).digest('hex'),positions:[0,39],
 offsetValidated:true,listAndSaveRejected:true,nativeTypingOrSave:false}));
