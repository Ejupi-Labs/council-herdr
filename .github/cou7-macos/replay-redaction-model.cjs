const assert=require('node:assert/strict');
const {png}=require('./visual-plan.cjs'),{plan,load}=require('./visual-input-plan.cjs');
const original=png(process.argv[2]), masked={...original,pixels:Buffer.from(original.pixels)},templates=load(__dirname);
for(let y=315;y<342;y++)for(let x=80;x<900;x++)for(let c=0;c<3;c++)masked.pixels[(y*masked.width+x)*4+c]=230;
assert.equal(plan(original,templates,0,0,'Title field').matched,true);
assert.equal(plan(masked,templates,0,0,'Title field').matched,true);
assert.equal(masked.pixels[(328*masked.width+140)*4],230);
console.log(JSON.stringify({scope:'offline_pixel_model_only',observed:'form_path_band_mask_preserves_control_anchors',
  band:{x:80,y:315,width:820,height:27},actualMacRedaction:'not_yet_tested',accountTextIncluded:false}));
