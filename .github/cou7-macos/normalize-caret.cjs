const {png}=require('./visual-plan.cjs'),{writePixels}=require('./redact-png.cjs');
function normalize(source,dest) {
 const image=png(source),{width,height}=image;if(width!==1024||height!==681)throw Error('unexpected_geometry');
 const pixels=Buffer.from(image.pixels),values=[];
 for(let y=489;y<=505;y++){const i=(y*width+266)*4;values.push([...pixels.subarray(i,i+4)]);}
 const white=values.every(p=>p[0]===255&&p[1]===255&&p[2]===255&&p[3]===255);
 const caret=values.every(p=>p[0]===27&&p[1]===27&&p[2]===30&&p[3]===255);
 if(!white&&!caret)throw Error('unrecognized_caret_column');
 for(let y=489;y<=505;y++){const i=(y*width+266)*4;pixels[i]=255;pixels[i+1]=255;pixels[i+2]=255;pixels[i+3]=255}
 return {...writePixels(dest,width,height,pixels),caretPresent:caret};
}
if(require.main===module){try{console.log(JSON.stringify(normalize(process.argv[2],process.argv[3])))}catch(e){console.error(e.message);process.exitCode=1}}
module.exports={normalize};
