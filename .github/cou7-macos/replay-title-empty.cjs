const assert=require('node:assert/strict'),fs=require('node:fs'),{png}=require('./visual-plan.cjs');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return[JSON.parse(x)]}catch{return[]}});
assert.ok(rows.some(x=>x.stage==='actor_response'&&x.interface==='native_unicode_key_events'&&x.eventCount===46));
assert.ok(rows.some(x=>x.stage==='title_visible_readback'&&x.titleExact===false));
assert.ok(rows.some(x=>x.stage==='controller_summary'&&x.workItemMutations===0));
const a=png(process.argv[3]),b=png(process.argv[4]);let changed=0;
for(let y=410;y<440;y++)for(let x=96;x<350;x++){const i=(y*a.width+x)*4;if(a.pixels[i]!==b.pixels[i]||a.pixels[i+1]!==b.pixels[i+1]||a.pixels[i+2]!==b.pixels[i+2])changed++}
assert.equal(changed,0);
console.log(JSON.stringify({sourceRun:46195792149,unicodeEvents:46,titleAreaChangedPixels:changed,
  firstUnverified:'rendered_title',causality:'input_focus_or_capture_timing_unknown',workItemMutations:0}));
