const assert=require('node:assert/strict'),{png}=require('./visual-plan.cjs');
const original=png(process.argv[2]);
for(const shift of [0,39]) {
 const frame={...original,pixels:Buffer.from(original.pixels)};
 if(shift) for(let y=frame.height-1;y>=280+shift;y--)for(let x=0;x<frame.width;x++)for(let c=0;c<4;c++)
   frame.pixels[(y*frame.width+x)*4+c]=original.pixels[((y-shift)*frame.width+x)*4+c];
 const before=Buffer.from(frame.pixels),top=315+shift;
 for(let y=top;y<top+27;y++)for(let x=80;x<900;x++)for(let c=0;c<3;c++)frame.pixels[(y*frame.width+x)*4+c]=230;
 assert.equal(frame.pixels[((top+13)*frame.width+140)*4],230);
 assert.equal(frame.pixels[((285+shift)*frame.width+125)*4],before[((285+shift)*frame.width+125)*4]);
 assert.equal(frame.pixels[((347+shift)*frame.width+110)*4],before[((347+shift)*frame.width+110)*4]);
}
console.log(JSON.stringify({scope:'offline_simulated_shift',offsets:[0,39],pathBandMasked:true,headingAndTitleAreaPreserved:true,nativeRedaction:'not_yet_tested'}));
