const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {png}=require('./visual-plan.cjs'),{redact}=require('./redact-png.cjs');
const source=process.argv[2],a=png(source),dir=fs.mkdtempSync(path.join(os.tmpdir(),'cou7-redaction-'));
for(const top of [315,354]) {
 const dest=path.join(dir,`${top}.png`),report=redact(source,dest,top),b=png(dest);assert.equal(report.verified,true);
 let changed=0;
 for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++)for(let c=0;c<4;c++) {
  const i=(y*a.width+x)*4+c,inside=x>=80&&x<900&&y>=top&&y<top+27;
  if(inside){assert.equal(b.pixels[i],c===3?255:230);if(a.pixels[i]!==b.pixels[i])changed++}
  else assert.equal(b.pixels[i],a.pixels[i]);
 }
 assert.ok(changed>0);fs.unlinkSync(dest);
}
fs.rmdirSync(dir);
console.log(JSON.stringify({scope:'offline_real_PNG_roundtrip',bands:[315,354],insideVerified:true,outsideByteExact:true,nativeCaptureIntegration:'not_yet_tested'}));
