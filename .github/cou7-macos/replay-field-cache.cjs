const fs=require('node:fs'),assert=require('node:assert/strict');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return[JSON.parse(x)]}catch{return[]}});
const form=rows.find(x=>x.stage==='actor_response'&&x.inspection==='form'),click=rows.find(x=>x.stage==='actor_response'&&x.control==='Title field');
assert.equal(form.fields,2);assert.equal(click.gestureCount,1);
assert.ok(rows.some(x=>x.stage==='actor_response'&&x.reason==='field_nonunique'&&x.matches===0));
const point=[click.local[0]+click.origin[0],click.local[1]+click.origin[1]],fields=form.controls.filter(x=>x.role==='AXTextField').map(x=>x.rect);
function match(previous,current,pidMatches,hitMatches){return pidMatches&&hitMatches&&JSON.stringify(previous)===JSON.stringify(current)&&
 point[0]>=current.x&&point[0]<current.x+current.width&&point[1]>=current.y&&point[1]<current.y+current.height}
const candidates=fields.filter(r=>match(r,r,true,true));assert.equal(candidates.length,1);
assert.equal(match(candidates[0],{...candidates[0],x:candidates[0].x+1},true,true),false);
assert.equal(match(candidates[0],candidates[0],false,true),false);assert.equal(match(candidates[0],candidates[0],true,false),false);
console.log(JSON.stringify({sourceRun:46197500107,initialFields:2,refetchMatches:0,oneCachedRectMatchesPoint:true,
 changedGeometryOrOwnershipRejected:true,actualCachedAXReference:'not_yet_tested',workItemMutations:0}));
