const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{png}=require('./visual-plan.cjs'),{plan}=require('./visual-confirm-plan.cjs');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return[JSON.parse(x)]}catch{return[]}});
assert.ok(rows.some(x=>x.stage==='actor_visible_readback'&&x.actorExact===true));
assert.ok(rows.some(x=>x.stage==='created_readback'&&x.pass===true&&x.revision===1&&x.roleId==='verifier'));
assert.equal(rows.some(x=>x.stage==='actor_response'&&x.name==='Confirm delegation'&&x.gestureCount===1),false);
const frame=png(process.argv[3]),yes=plan(frame,frame,__dirname,0,0);assert.equal(yes.matched,true);assert.deepEqual(yes.point,[165,441]);
assert.deepEqual(plan(frame,frame,__dirname,200,100).point,[365,541]);
const caret={...frame,pixels:Buffer.from(frame.pixels)};for(let y=390;y<=406;y++)for(const x of [155,156])caret.pixels.fill(255,(y*frame.width+x)*4,(y*frame.width+x)*4+3);
assert.equal(plan(caret,frame,__dirname,0,0).matched,true);
for(const [x,y] of [[110,398],[361,256],[110,307]]){const changed={...frame,pixels:Buffer.from(frame.pixels)};for(let dy=0;dy<8;dy++)for(let dx=0;dx<8;dx++)changed.pixels.fill(0,((y+dy)*frame.width+x+dx)*4,((y+dy)*frame.width+x+dx)*4+3);assert.equal(plan(changed,frame,__dirname,0,0).matched,false)}
console.log(JSON.stringify({sourceRun:46200519050,sourceSha256:crypto.createHash('sha256').update(fs.readFileSync(process.argv[3])).digest('hex'),
 actorPreviouslyExact:true,revisionAndRolePinned:true,caretOnlyAllowed:true,changedActorOrBindingRejected:true,actualConfirmation:false}));
