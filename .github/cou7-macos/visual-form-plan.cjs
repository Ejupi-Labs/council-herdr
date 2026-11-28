const path=require('node:path');
const {png,score}=require('./visual-plan.cjs');
function plan(frame,templates,x,y) {
  if(frame.width!==1024||frame.height!==681||!Number.isFinite(x)||!Number.isFinite(y)||
     templates.heading.width!==115||templates.heading.height!==23||templates.role.width!==140||templates.role.height!==23||
     templates.empty.width!==132||templates.empty.height!==25||templates.button.width!==124||templates.button.height!==28)
    return {matched:false,reason:'unexpected_geometry',point:null};
  const candidates=[];
  for(let shift=0;shift<=45;shift++) {
    const scores={heading:score(frame,templates.heading,78,272+shift),role:score(frame,templates.role,151,338+shift),
      empty:score(frame,templates.empty,116,486+shift),button:score(frame,templates.button,823,271+shift)};
    if(Object.values(scores).every(v=>v<=3)) candidates.push({shift,scores});
  }
  if(candidates.length!==1) return {matched:false,reason:'anchors_nonunique_or_missing',candidates:candidates.length,point:null};
  const {shift,scores}=candidates[0], local=[884,285+shift];
  return {matched:true,scores,local,origin:[x,y],point:[x+local[0],y+local[1]]};
}
function load(dir) {return {heading:png(path.join(dir,'form-list-heading.png')),role:png(path.join(dir,'form-list-role.png')),
  empty:png(path.join(dir,'form-list-empty.png')),button:png(path.join(dir,'form-list-new.png'))};}
if(require.main===module) {
  try {const r=plan(png(process.argv[2]),load(process.argv[3]),Number(process.argv[4]),Number(process.argv[5])); console.log(JSON.stringify(r));process.exitCode=r.matched?0:1;}
  catch(e){console.log(JSON.stringify({matched:false,reason:e.message,point:null}));process.exitCode=1;}
}
module.exports={plan,load};
