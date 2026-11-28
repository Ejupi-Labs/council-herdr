const fs=require('node:fs'),zlib=require('node:zlib'),{png}=require('./visual-plan.cjs');
function crc32(buf){let v=0xffffffff;for(const b of buf){v^=b;for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0)}return (v^0xffffffff)>>>0}
function chunk(type,data){const name=Buffer.from(type),out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);name.copy(out,4);data.copy(out,8);out.writeUInt32BE(crc32(Buffer.concat([name,data])),data.length+8);return out}
function writePixels(dest,width,height,pixels){
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width);ihdr.writeUInt32BE(height,4);ihdr[8]=8;ihdr[9]=6;
 const stride=width*4,raw=Buffer.alloc((stride+1)*height);for(let y=0;y<height;y++)pixels.copy(raw,y*(stride+1)+1,y*stride,(y+1)*stride);
 const encoded=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
 fs.writeFileSync(dest,encoded,{flag:'wx'});
 try {
  const result=png(dest);if(!result.pixels.equals(pixels))throw Error('redaction_roundtrip_failed');
  return {verified:true,width,height};
 } catch(e) {try{fs.unlinkSync(dest)}catch{};throw e}
}
function redact(source,dest,top,right=900){
 const image=png(source),{width,height}=image;
 if(width!==1024||height!==681||!Number.isInteger(top)||top<0||top+27>height||!Number.isInteger(right)||right<=80||right>width)throw Error('unexpected_geometry');
 const pixels=Buffer.from(image.pixels);
 for(let y=top;y<top+27;y++)for(let x=80;x<right;x++){const i=(y*width+x)*4;pixels[i]=230;pixels[i+1]=230;pixels[i+2]=230;pixels[i+3]=255}
 return {...writePixels(dest,width,height,pixels),top,right};
}
if(require.main===module){try{console.log(JSON.stringify(redact(process.argv[2],process.argv[3],Number(process.argv[4]),process.argv[5]===undefined?900:Number(process.argv[5]))))}catch(e){console.error(e.message);process.exitCode=1}}
module.exports={redact,writePixels};
