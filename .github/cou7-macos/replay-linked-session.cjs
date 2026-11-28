const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {png}=require('./visual-plan.cjs'),{plan,load}=require('./visual-linked-session-plan.cjs'),templates=load(__dirname);
const positive=png(process.argv[2]),negative=png(process.argv[3]);
assert.deepEqual(plan(positive,templates,0,25).point,[158,468]);assert.deepEqual(plan(positive,templates,200,100).point,[358,543]);
assert.equal(plan(negative,templates,0,25).matched,false);
const wrong={...positive,pixels:Buffer.from(positive.pixels)};
for(let y=297;y<322;y++)for(let x=93;x<343;x++){const i=(y*wrong.width+x)*4;wrong.pixels[i]=wrong.pixels[i+1]=wrong.pixels[i+2]=255;}
assert.equal(plan(wrong,templates,0,25).matched,false);
console.log(JSON.stringify({sourceRun:46203283296,sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[2])).digest('hex'),
 delegationFrameMatched:true,offsetVerified:true,handoffAndWrongCriterionRejected:true,nativeClickPerformed:false}));
