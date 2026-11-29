const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{png}=require('./visual-plan.cjs'),{plan,load}=require('./visual-delegate-plan.cjs'),t=load(__dirname);
const form=png(process.argv[2]),detail=png(process.argv[3]),old=png(process.argv[4]),a=plan(form,t,0,0,'Actor field');
assert.equal(a.matched,true);assert.deepEqual(a.point,[500,399]);assert.deepEqual(plan(form,t,200,100,'Actor field').point,[700,499]);
assert.equal(plan(detail,t,0,0,'Actor field').matched,false);assert.equal(plan(old,t,0,0,'Actor field').matched,false);
assert.equal(plan(form,t,0,0,'Confirm delegation').matched,false);
for(const [x,y] of [[360,250],[120,291],[110,361],[170,431]]){const changed={...form,pixels:Buffer.from(form.pixels)};for(let dy=0;dy<20;dy++)for(let dx=0;dx<20;dx++)changed.pixels.fill(0,((y+dy)*form.width+x+dx)*4,((y+dy)*form.width+x+dx)*4+3);assert.equal(plan(changed,t,0,0,'Actor field').matched,false)}
console.log(JSON.stringify({sourceRun:46199008564,sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[2])).digest('hex'),
 revisionRoleAndFormMatched:true,offsetValidated:true,detailOldAndAlteredAnchorsRejected:true,actualActorInput:false}));
