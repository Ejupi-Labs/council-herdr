const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {png,plan} = require('./visual-plan.cjs');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return[JSON.parse(x)]}catch{return[]}});
assert.ok(rows.some(x=>x.stage==='actor_response' && x.interface==='ScreenCaptureKit_owned_window' && x.ok));
assert.ok(rows.some(x=>x.stage==='actor_response' && x.reason==='control_unavailable_or_nonunique'));
const dir=__dirname, frame=png(process.argv[3]), loading=png(process.argv[4]);
const templates={council:png(path.join(dir,'visual-council.png')),project:png(path.join(dir,'visual-project.png')),workItems:png(path.join(dir,'visual-work-items.png'))};
const zero=plan(frame,templates,0,0), shifted=plan(frame,templates,200,100), negative=plan(loading,templates,0,0);
assert.equal(zero.matched,true); assert.deepEqual(zero.point,[380,245]);
assert.equal(shifted.matched,true); assert.deepEqual(shifted.point,[580,345]);
assert.equal(negative.matched,false); assert.equal(negative.point,null);
const changed={...frame,pixels:Buffer.from(frame.pixels)};
for(let y=233;y<256;y++) for(let x=337;x<427;x++) for(let c=0;c<3;c++) changed.pixels[(y*changed.width+x)*4+c]=255;
const changedResult=plan(changed,templates,0,0);
assert.equal(changedResult.matched,false); assert.equal(changedResult.point,null);
assert.equal(plan({...frame,width:1023},templates,0,0).matched,false);
console.log(JSON.stringify({sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46190793265',
  nativeFrameSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[3])).digest('hex'),
  positive:zero.scores,offsetPoint:shifted.point,loadingNegative:negative.scores,alteredButtonRejected:true,
  malformedGeometryRejected:true,negativeEmitsInput:false,actualNativeClick:'not_yet_tested'}));
