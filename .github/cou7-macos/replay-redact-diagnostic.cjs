const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {png}=require('./visual-plan.cjs'),{writePixels}=require('./redact-png.cjs'),{sanitize}=require('./redact-delegate.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cou7-mask-diagnostic-'));
try {
  const source=png(process.argv[2]),pixels=Buffer.from(source.pixels);
  for(let y=193;y<215;y++)for(let x=94;x<199;x++){const i=(y*source.width+x)*4;pixels[i]=pixels[i+1]=pixels[i+2]=255;}
  const input=path.join(dir,'changed.png'),output=path.join(dir,'masked.png');
  writePixels(input,source.width,source.height,pixels);
  const result=sanitize(input,output,__dirname),masked=png(output);
  assert.equal(result.matched,false);assert.equal(result.verified,true);assert.equal(result.right,900);
  for(let y=244;y<271;y++)for(let x=80;x<900;x++){const i=(y*source.width+x)*4;assert.deepEqual([...masked.pixels.subarray(i,i+4)],[230,230,230,255]);}
  assert.equal(result.reason,'delegate_anchor_mismatch');
  console.log(JSON.stringify({sourceRun:46201534591,test:'offline_modified_native_frame',mismatchReproduced:true,fullPathAndRevisionMasked:true,gestureAuthorized:false,liveCause:'not_yet_identified'}));
} finally {fs.rmSync(dir,{recursive:true,force:true});}
