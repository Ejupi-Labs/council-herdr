const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {png}=require('./visual-plan.cjs'),{plan,load}=require('./visual-reopened-item-plan.cjs'),templates=load(__dirname);
const positive=png(process.argv[2]),negative=png(process.argv[3]);
const a=plan(positive,templates,0,25),b=plan(positive,templates,200,100);
assert.equal(a.matched,true);assert.deepEqual(a.point,[156,615]);assert.deepEqual(b.point,[356,690]);
assert.equal(plan(negative,templates,0,25).matched,false);
const wrong={...positive,pixels:Buffer.from(positive.pixels)};
for(let y=491;y<513;y++)for(let x=92;x<292;x++){const i=(y*wrong.width+x)*4;wrong.pixels[i]=wrong.pixels[i+1]=wrong.pixels[i+2]=255;}
assert.equal(plan(wrong,templates,0,25).matched,false);
console.log(JSON.stringify({sourceRun:46202802296,sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[2])).digest('hex'),
 sameItemListMatched:true,offsetVerified:true,workspaceAndWrongTitleRejected:true,nativeClickPerformed:false}));
