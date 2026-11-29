const fs = require('node:fs');
const zlib = require('node:zlib');
const path = require('node:path');
function png(file) {
  const b = fs.readFileSync(file), signature = '89504e470d0a1a0a';
  if (b.subarray(0,8).toString('hex') !== signature) throw Error('invalid_png');
  let offset=8, width, height, idat=[];
  while (offset + 12 <= b.length) {
    const size=b.readUInt32BE(offset), type=b.toString('ascii',offset+4,offset+8);
    if (size > b.length - offset - 12) throw Error('invalid_png_chunk');
    const data=b.subarray(offset+8,offset+8+size);
    if(type==='IHDR') {
      width=data.readUInt32BE(0); height=data.readUInt32BE(4);
      if(data[8]!==8 || data[9]!==6 || data[12]!==0 || width>2048 || height>2048) throw Error('unsupported_png');
    }
    if(type==='IDAT') idat.push(data);
    offset += size+12;
    if(type==='IEND') break;
  }
  if(!width || !height || !idat.length) throw Error('invalid_png');
  const stride=width*4, input=zlib.inflateSync(Buffer.concat(idat), {maxOutputLength:(stride+1)*height});
  if(input.length!==(stride+1)*height) throw Error('invalid_png_size');
  const pixels=Buffer.alloc(stride*height);
  const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
  for(let y=0;y<height;y++) {
    const filter=input[y*(stride+1)];
    if(filter>4) throw Error('unsupported_png_filter');
    for(let x=0;x<stride;x++) {
      const raw=input[y*(stride+1)+1+x], idx=y*stride+x;
      const a=x>=4?pixels[idx-4]:0, up=y?pixels[idx-stride]:0, corner=y&&x>=4?pixels[idx-stride-4]:0;
      pixels[idx]=(raw+(filter===0?0:filter===1?a:filter===2?up:filter===3?Math.floor((a+up)/2):paeth(a,up,corner)))&255;
    }
  }
  return {width,height,pixels};
}
function score(frame, template, left, top) {
  let sum=0;
  for(let y=0;y<template.height;y++) for(let x=0;x<template.width;x++) for(let c=0;c<3;c++) {
    sum+=Math.abs(template.pixels[(y*template.width+x)*4+c]-frame.pixels[((y+top)*frame.width+x+left)*4+c]);
  }
  return sum/(template.width*template.height*3);
}
function plan(frame, templates, originX, originY) {
  if(frame.width!==1024 || frame.height!==681 || !Number.isFinite(originX) || !Number.isFinite(originY) ||
     templates.council.width!==76 || templates.council.height!==24 || templates.project.width!==85 || templates.project.height!==24 ||
     templates.workItems.width!==90 || templates.workItems.height!==23) return {matched:false,reason:'unexpected_geometry',point:null};
  const scores={council:score(frame,templates.council,126,24),project:score(frame,templates.project,139,157)};
  if(Object.values(scores).some(x=>x>3)) return {matched:false,reason:'anchor_mismatch',scores,point:null};
  const candidates=[];
  for(let y=225;y<=280;y++) {
    const value=score(frame,templates.workItems,337,y);
    if(value<=3) candidates.push({y,score:value});
  }
  if(candidates.length!==1) return {matched:false,reason:'button_nonunique_or_missing',scores,candidates:candidates.length,point:null};
  scores.workItems=candidates[0].score;
  const local=[380,candidates[0].y+12];
  return {matched:true,scores,local,origin:[originX,originY],point:[originX+local[0],originY+local[1]]};
}
function main(argv) {
  const [frameFile, templateDir, x, y]=argv;
  const result=plan(png(frameFile),{
    council:png(path.join(templateDir,'visual-council.png')),
    project:png(path.join(templateDir,'visual-project.png')),
    workItems:png(path.join(templateDir,'visual-work-items.png'))
  },Number(x),Number(y));
  console.log(JSON.stringify(result));
  return result.matched ? 0 : 1;
}
if(require.main===module) { try{process.exitCode=main(process.argv.slice(2));}catch(e){console.log(JSON.stringify({matched:false,reason:e.message,point:null}));process.exitCode=1;} }
module.exports={png,plan,score};
