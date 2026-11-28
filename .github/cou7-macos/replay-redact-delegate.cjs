const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {png}=require('./visual-plan.cjs'),{sanitize}=require('./redact-delegate.cjs'),{plan,load}=require('./visual-delegate-plan.cjs'),t=load(__dirname);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cou7-delegate-mask-'));
for(const [i,source] of process.argv.slice(2).entries()){
 const dest=path.join(dir,`${i}.png`),a=png(source),r=sanitize(source,dest,__dirname),b=png(dest);
 assert.equal(plan(b,t,0,0,'Actor field').matched,true);assert.equal(r.right,r.revisionX-7);
 for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++)for(let c=0;c<4;c++){
  const k=(y*a.width+x)*4+c;if(x>=80&&x<r.right&&y>=244&&y<271)assert.equal(b.pixels[k],c===3?255:230);else assert.equal(b.pixels[k],a.pixels[k]);
 }
 fs.unlinkSync(dest);
}
fs.rmdirSync(dir);
console.log(JSON.stringify({scope:'offline_real_delegate_PNGs',dynamicPathBand:true,revisionAndOtherPixelsPreserved:true,nativeIntegration:'not_yet_tested'}));
