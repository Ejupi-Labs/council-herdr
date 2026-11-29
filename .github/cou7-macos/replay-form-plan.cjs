const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {png}=require('./visual-plan.cjs'),{plan,load}=require('./visual-form-plan.cjs');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return[JSON.parse(x)]}catch{return[]}});
const click=rows.find(x=>x.stage==='actor_response'&&x.interface==='ScreenCaptureKit_guarded_CGEvent');
const post=rows.find(x=>x.stage==='work_items_postcondition');
assert.equal(click.gestureCount,1);assert.equal(click.systemAXHitMatchesTargetTwice,true);assert.equal(post.observed,false);
const frame=png(process.argv[3]),negative=png(process.argv[4]),templates=load(__dirname);
const zero=plan(frame,templates,0,0),shift=plan(frame,templates,200,100),no=plan(negative,templates,0,0);
assert.equal(zero.matched,true);assert.deepEqual(zero.point,[884,285]);assert.deepEqual(shift.point,[1084,385]);
assert.equal(no.matched,false);assert.equal(no.point,null);
const changed={...frame,pixels:Buffer.from(frame.pixels)};
for(let y=271;y<299;y++)for(let x=823;x<947;x++)for(let c=0;c<3;c++)changed.pixels[(y*changed.width+x)*4+c]=255;
assert.equal(plan(changed,templates,0,0).matched,false);
assert.equal(plan({...frame,width:1023},templates,0,0).matched,false);
console.log(JSON.stringify({sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46192271209',
  nativeAfterSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[3])).digest('hex'),
  observed:'one_guarded_navigation_list_visible_AX_unavailable',positive:zero.scores,offsetPoint:shift.point,
  nativePreviousScreenNegative:no.scores,alteredButtonRejected:true,malformedGeometryRejected:true,
  formClick:'not_yet_tested',workItemMutations:0}));
