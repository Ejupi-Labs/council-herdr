const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{png}=require('./visual-plan.cjs');
const {load}=require('./visual-input-plan.cjs'),{plan}=require('./visual-save-plan.cjs'),t=load(__dirname);
const selected=png(process.argv[2]),unselected=png(process.argv[3]),list=png(process.argv[4]);
const yes=plan(selected,t,0,0),offset=plan(selected,t,200,100);assert.equal(yes.matched,true);assert.deepEqual(yes.point,[155,648]);
assert.deepEqual(offset.point,[355,748]);assert.equal(plan(unselected,t,0,0).matched,false);assert.equal(plan(list,t,0,0).matched,false);
const noBorder={...selected,pixels:Buffer.from(selected.pixels)},noSave={...selected,pixels:Buffer.from(selected.pixels)};
for(const [x,y] of [[100,593],[120,593],[200,593],[230,593],[100,622],[200,622]])noBorder.pixels.fill(255,(y*selected.width+x)*4,(y*selected.width+x)*4+3);
for(const [x,y] of [[100,640],[110,640],[200,640],[110,654]])noSave.pixels.fill(141,(y*selected.width+x)*4,(y*selected.width+x)*4+3);
assert.equal(plan(noBorder,t,0,0).matched,false);assert.equal(plan(noSave,t,0,0).matched,false);
console.log(JSON.stringify({sourceRun:46196810577,sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[2])).digest('hex'),
 selectedRoleAndSave:true,offsetValidated:true,unselectedListAndAlteredSignalsRejected:true,actualSave:false}));
