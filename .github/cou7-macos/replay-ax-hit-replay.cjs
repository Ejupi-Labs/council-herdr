const fs=require('node:fs'),assert=require('node:assert/strict');
const rows=fs.readFileSync(process.argv[2],'utf8').split('\n').flatMap(x=>{try{return[JSON.parse(x)]}catch{return[]}});
const h=rows.find(x=>x.stage==='actor_response'&&x.reason==='visual_hit_or_geometry_guard_failed');
assert.equal(h.targetRank,1); assert.equal(h.topClass,'other'); assert.equal(h.topLayer,20);
assert.equal(h.frame.x,h.targetBounds.X); assert.equal(h.frame.y,h.targetBounds.Y);
assert.equal(h.frame.width,h.targetBounds.Width); assert.equal(h.frame.height,h.targetBounds.Height);
const sameTarget = x => x.hitError===0 && x.pidError===0 && x.owner==='target';
assert.equal(sameTarget({hitError:0,pidError:0,owner:'target'}),true);
assert.equal(sameTarget({hitError:0,pidError:0,owner:'other'}),false);
assert.equal(sameTarget({hitError:-1,pidError:0,owner:'target'}),false);
console.log(JSON.stringify({sourceRun:'https://github.com/Ejupi-Labs/council-herdr/actions/runs/46191730312',
  observed:'matching_target_geometry_with_other_layer_20_above', model:'system_AX_hit_requires_target_pid',
  liveAXHit:'not_yet_observed', actualClickEmitted:false}));
