const fs=require('node:fs'),assert=require('node:assert/strict');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return[JSON.parse(x)]}catch{return[]}});
const h=rows.find(x=>x.stage==='actor_response'&&x.reason==='visual_hit_or_geometry_guard_failed');
assert.equal(h.axHitClass,'target'); assert.equal(h.axHitError,0); assert.equal(h.axHitPidError,0);
assert.equal(h.targetRank,1); assert.equal(h.frame.x,h.targetBounds.X); assert.equal(h.frame.y,h.targetBounds.Y);
assert.equal(h.frame.width,h.targetBounds.Width); assert.equal(h.frame.height,h.targetBounds.Height);
const eligible = x => x.first==='target' && x.second==='target' && x.targetWindowMatches && x.geometryMatches && x.front && x.visual;
const yes={first:'target',second:'target',targetWindowMatches:true,geometryMatches:true,front:true,visual:true};
assert.equal(eligible(yes),true);
for(const bad of [{...yes,first:'other'},{...yes,second:'other'},{...yes,targetWindowMatches:false},{...yes,geometryMatches:false},{...yes,front:false},{...yes,visual:false}]) assert.equal(eligible(bad),false);
console.log(JSON.stringify({sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46192006628',
  observed:'system_AX_hit_target_with_matching_frame', model:'two_target_hits_and_unchanged_geometry_required',
  cases:'positive_and_six_negative', actualClickEmitted:false, nextNativeClick:'not_yet_tested'}));
