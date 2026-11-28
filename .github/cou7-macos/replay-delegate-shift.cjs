const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{png}=require('./visual-plan.cjs'),{plan,load}=require('./visual-delegate-plan.cjs'),t=load(__dirname);
const a=png(process.argv[2]),b=png(process.argv[3]),negative=png(process.argv[4]);
const old=plan(a,t,0,0,'Actor field'),current=plan(b,t,200,100,'Actor field');assert.equal(old.matched,true);assert.equal(current.matched,true);
assert.equal(old.revisionX,350);assert.equal(current.revisionX,352);assert.deepEqual(current.point,[700,499]);
assert.equal(plan(negative,t,0,0,'Actor field').matched,false);
const changed={...b,pixels:Buffer.from(b.pixels)};for(let y=250;y<265;y++)for(let x=355;x<380;x++)changed.pixels.fill(0,(y*b.width+x)*4,(y*b.width+x)*4+3);
assert.equal(plan(changed,t,0,0,'Actor field').matched,false);
const erased={...b,pixels:Buffer.from(b.pixels)};for(let y=251;y<261;y++)for(let x=361;x<365;x++)erased.pixels.fill(255,(y*b.width+x)*4,(y*b.width+x)*4+3);
assert.equal(plan(erased,t,0,0,'Actor field').matched,false);
const wrongRole={...b,pixels:Buffer.from(b.pixels)};for(let y=301;y<313;y++)for(let x=94;x<130;x++)wrongRole.pixels.fill(255,(y*b.width+x)*4,(y*b.width+x)*4+3);
assert.equal(plan(wrongRole,t,0,0,'Actor field').matched,false);
console.log(JSON.stringify({sourceRun:46199580192,sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[3])).digest('hex'),
 revisionX:[350,352],bothRecognized:true,offsetValidated:true,negativeDigitAndRoleErasureRejected:true,actualActorInput:false}));
