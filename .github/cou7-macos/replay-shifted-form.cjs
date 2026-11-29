const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {png}=require('./visual-plan.cjs'),{plan,load}=require('./visual-form-plan.cjs'),t=load(__dirname);
const shifted=png(process.argv[2]),original=png(process.argv[3]),negative=png(process.argv[4]);
for(const [f,p] of [[shifted,[884,324]],[original,[884,285]]]) {
 const a=plan(f,t,0,0),b=plan(f,t,200,100);assert.equal(a.matched,true);assert.deepEqual(a.point,p);
 assert.deepEqual(b.point,[p[0]+200,p[1]+100]);
}
assert.equal(plan(negative,t,0,0).matched,false);
const changed={...shifted,pixels:Buffer.from(shifted.pixels)};
for(let y=0;y<t.button.height;y++)for(let x=0;x<t.button.width;x++)for(let c=0;c<3;c++)changed.pixels[((y+310)*changed.width+x+823)*4+c]=255;
assert.equal(plan(changed,t,0,0).matched,false);
console.log(JSON.stringify({sourceRun:46194643943,sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[2])).digest('hex'),
  positions:[0,39],offsetValidated:true,workspaceAndAlteredButtonRejected:true,actualShiftedClick:false}));
