const fs=require('node:fs'),assert=require('node:assert/strict'),{png}=require('./visual-plan.cjs'),{compare}=require('./frame-stability.cjs');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return[JSON.parse(x)]}catch{return[]}});
assert.ok(rows.some(x=>x.stage==='criteria_visible_readback'&&x.titleAndCriteriaExact===true));
assert.ok(rows.some(x=>x.stage==='pre_save_visual_readback'&&x.selectedRole===true&&x.saveEnabled===true&&x.titleAndCriteriaExact===false));
const before=png(process.argv[3]),after=png(process.argv[4]),result=compare(before,after);
assert.deepEqual(result,{stable:true,titleChanges:0,criteriaChanges:0,caretChanges:17});
for(const [x,y] of [[120,386],[120,477],[270,500]]){const changed={...after,pixels:Buffer.from(after.pixels)};changed.pixels[(y*after.width+x)*4]^=255;assert.equal(compare(before,changed).stable,false)}
console.log(JSON.stringify({sourceRun:46197806370,priorVisionExact:true,titleChangedPixels:0,criteriaNonCaretChangedPixels:0,caretChangedPixels:17,
 changedTextRejected:true,actualSave:false}));
