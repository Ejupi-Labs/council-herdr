const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path');
const {png,plan}=require('./visual-plan.cjs'), dir=__dirname;
const t={council:png(path.join(dir,'visual-council.png')),project:png(path.join(dir,'visual-project.png')),workItems:png(path.join(dir,'visual-work-items.png'))};
const shifted=png(process.argv[2]), previous=png(process.argv[3]), negative=png(process.argv[4]);
for(const [frame,expected] of [[shifted,[380,284]],[previous,[380,245]]]) {
  const a=plan(frame,t,0,0),b=plan(frame,t,200,100);
  assert.equal(a.matched,true);assert.deepEqual(a.point,expected);assert.deepEqual(b.point,[expected[0]+200,expected[1]+100]);
}
assert.equal(plan(negative,t,0,0).matched,false);
const doubled={...previous,pixels:Buffer.from(previous.pixels)};
for(let y=0;y<t.workItems.height;y++) for(let x=0;x<t.workItems.width;x++) for(let c=0;c<4;c++)
  doubled.pixels[((y+272)*doubled.width+x+337)*4+c]=t.workItems.pixels[(y*t.workItems.width+x)*4+c];
assert.equal(plan(doubled,t,0,0).matched,false);
console.log(JSON.stringify({sourceRun:46194339227,sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[2])).digest('hex'),
  oldAndNewPosition:true,offsetValidated:true,listRejected:true,duplicateRejected:true,actualShiftedClick:false}));
