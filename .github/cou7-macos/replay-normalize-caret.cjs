const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {png}=require('./visual-plan.cjs'),{writePixels}=require('./redact-png.cjs'),{normalize}=require('./normalize-caret.cjs'),{compare}=require('./frame-stability.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cou7-caret-')),outputs=[];
for(const [i,source] of process.argv.slice(2).entries()) {
 const before=png(source),dest=path.join(dir,`${i}.png`),result=normalize(source,dest),after=png(dest);outputs.push(after);
 assert.equal(result.verified,true);
 for(let y=0;y<before.height;y++)for(let x=0;x<before.width;x++)for(let c=0;c<4;c++){
  const k=(y*before.width+x)*4+c;if(x===266&&y>=489&&y<=505)assert.equal(after.pixels[k],255);else assert.equal(after.pixels[k],before.pixels[k]);
 }
 fs.unlinkSync(dest);
}
if(outputs.length>=2)assert.deepEqual(compare(outputs[0],outputs[1]),{stable:true,titleChanges:0,criteriaChanges:0,caretChanges:0});
const malformed={...outputs[0],pixels:Buffer.from(outputs[0].pixels)},i=(493*malformed.width+266)*4;malformed.pixels[i]=99;
const bad=path.join(dir,'bad.png'),out=path.join(dir,'out.png');writePixels(bad,malformed.width,malformed.height,malformed.pixels);
assert.throws(()=>normalize(bad,out),/unrecognized_caret_column/);assert.equal(fs.existsSync(out),false);fs.unlinkSync(bad);fs.rmdirSync(dir);
console.log(JSON.stringify({scope:'offline_real_PNGs',onlyKnownCaretColumnChanged:true,nonCaretPixelsPreserved:true,normalizedTextRegionsIdentical:true,
 unknownColumnRejected:true,nativeVisionAfterNormalization:'not_yet_tested',actualSave:false}));
