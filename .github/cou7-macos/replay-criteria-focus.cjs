const assert=require('node:assert/strict'),fs=require('node:fs'),{png}=require('./visual-plan.cjs');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return [JSON.parse(x)]}catch{return []}});
assert.ok(rows.some(x=>x.stage==='actor_response'&&x.control==='Criteria field'&&x.fixtureCharacters===52&&x.eventCount===104));
assert.ok(rows.some(x=>x.stage==='criteria_visible_readback'&&x.titleAndCriteriaExact===false));
assert.ok(rows.some(x=>x.stage==='controller_summary'&&x.workItemMutations===0));
assert.equal(rows.some(x=>x.stage==='actor_response'&&x.control==='Select role'),false);
const a=png(process.argv[3]),b=png(process.argv[4]);
function delta(x1,y1,x2,y2){let n=0;for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++){const i=(y*a.width+x)*4;if(a.pixels[i]!==b.pixels[i]||a.pixels[i+1]!==b.pixels[i+1]||a.pixels[i+2]!==b.pixels[i+2])n++}return n}
const titleChanged=delta(100,410,350,440),criteriaChanged=delta(100,500,400,590);
assert.ok(titleChanged>0&&criteriaChanged>0);
console.log(JSON.stringify({sourceRun:46196528739,criteriaEvents:104,titleChangedPixels:titleChanged,criteriaChangedPixels:criteriaChanged,
 observedVisually:'first_character_entered_previous_field',focusTransition:'not_previously_awaited',roleGestures:0,workItemMutations:0}));
