const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {png}=require('./visual-plan.cjs'),{redact}=require('./redact-png.cjs');
const source=process.argv[2],a=png(source),dir=fs.mkdtempSync(path.join(os.tmpdir(),'cou7-redaction-'));
for(const [top,right] of [[315,900],[354,900],[530,900],[244,345]]) {
 const dest=path.join(dir,`${top}.png`),report=redact(source,dest,top,right),b=png(dest);assert.equal(report.verified,true);
 let changed=0;
 for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++)for(let c=0;c<4;c++) {
  const i=(y*a.width+x)*4+c,inside=x>=80&&x<right&&y>=top&&y<top+27;
  if(inside){assert.equal(b.pixels[i],c===3?255:230);if(a.pixels[i]!==b.pixels[i])changed++}
  else assert.equal(b.pixels[i],a.pixels[i]);
 }
 assert.ok(changed>0);fs.unlinkSync(dest);
}
const untouched=path.join(dir,'existing.png');fs.writeFileSync(untouched,'sentinel');
assert.throws(()=>redact(source,untouched,315));assert.equal(fs.readFileSync(untouched,'utf8'),'sentinel');fs.unlinkSync(untouched);
const invalid=path.join(dir,'invalid.png');assert.throws(()=>redact(source,invalid,-1));assert.equal(fs.existsSync(invalid),false);
fs.rmdirSync(dir);
console.log(JSON.stringify({scope:'offline_real_PNG_roundtrip',bands:[315,354,530,244],insideVerified:true,outsideByteExact:true,
 existingFilePreserved:true,invalidGeometryNoOutput:true,nativeCaptureIntegration:'not_yet_tested'}));
