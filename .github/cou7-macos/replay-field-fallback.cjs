const fs=require('node:fs'),assert=require('node:assert/strict'),{png}=require('./visual-plan.cjs'),{verify}=require('./field-fallback-plan.cjs');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return [JSON.parse(x)]}catch{return []}});
const form=rows.find(x=>x.stage==='actor_response'&&x.inspection==='form'),click=rows.find(x=>x.stage==='actor_response'&&x.control==='Title field');
assert.ok(rows.some(x=>x.stage==='actor_response'&&x.reason==='field_nonunique'&&x.cachedFields===2));
const point=[click.local[0]+click.origin[0],click.local[1]+click.origin[1]],rect=form.controls.filter(x=>x.role==='AXTextField').map(x=>x.rect).find(r=>point[0]>=r.x&&point[0]<r.x+r.width&&point[1]>=r.y&&point[1]<r.y+r.height);
const meta={point,origin:click.origin,rect,windowOwned:true,windowBoundsUnchanged:true,frontmost:true,hitTargetTwice:true,cachedOwnerVerified:true};
assert.equal(verify(png(process.argv[3]),__dirname,'Title field',meta).matched,true);
for(const key of ['windowOwned','windowBoundsUnchanged','frontmost','hitTargetTwice','cachedOwnerVerified'])assert.equal(verify(png(process.argv[3]),__dirname,'Title field',{...meta,[key]:false}).matched,false);
assert.equal(verify(png(process.argv[4]),__dirname,'Title field',meta).matched,false);
assert.equal(verify(png(process.argv[3]),__dirname,'Title field',{...meta,point:[point[0]+1000,point[1]]}).matched,false);
const delegateRows=fs.readFileSync(process.argv[5],'utf8').split('\n').flatMap(x=>{try{return [JSON.parse(x)]}catch{return[]}});
const delegateForm=delegateRows.find(x=>x.stage==='actor_response'&&x.inspection==='delegate_form');
const delegateFields=delegateForm.controls.filter(x=>x.role==='AXTextField');assert.equal(delegateFields.length,1);
const delegateMeta={...meta,point:[500,424],origin:[0,25],rect:delegateFields[0].rect};
assert.equal(verify(png(process.argv[6]),__dirname,'Actor field',delegateMeta).matched,true);
assert.equal(verify(png(process.argv[6]),__dirname,'Actor field',{...delegateMeta,hitTargetTwice:false}).matched,false);
console.log(JSON.stringify({sourceRun:46200028298,actualFieldReferenceUnavailable:true,realFrameAndCachedGeometryMatched:true,
 wrongWindowHitFocusAndFrameRejected:true,delegateFrameAndFieldMatched:true,nativeFallback:'not_yet_tested',workItemMutations:0}));
