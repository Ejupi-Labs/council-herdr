const path=require('node:path');
const {png,score}=require('./visual-plan.cjs');
const points={'Title field':[500,385],'Criteria field':[500,505],'Select role':[160,608]};
function plan(frame,t,x,y,name) {
  if(frame.width!==1024||frame.height!==681||!Number.isFinite(x)||!Number.isFinite(y)||!points[name]||
     t.heading.width!==145||t.heading.height!==23||t.title.width!==62||t.title.height!==18||
     t.criteria.width!==165||t.criteria.height!==22||t.role.width!==142||t.role.height!==28)
    return {matched:false,reason:'unexpected_geometry_or_control',point:null};
  const candidates=[];
  for(let shift=0;shift<=45;shift++) {
    const scores={heading:score(frame,t.heading,116,285+shift),title:score(frame,t.title,92,347+shift),
      criteria:score(frame,t.criteria,92,414+shift),role:score(frame,t.role,94,594+shift)};
    if(Object.values(scores).every(v=>v<=3)) candidates.push({shift,scores});
  }
  if(candidates.length!==1) return {matched:false,reason:'anchors_nonunique_or_missing',candidates:candidates.length,point:null};
  const {shift,scores}=candidates[0],local=[points[name][0],points[name][1]+shift];
  return {matched:true,scores,local,origin:[x,y],point:[x+local[0],y+local[1]]};
}
function load(dir) {return {heading:png(path.join(dir,'input-heading.png')),title:png(path.join(dir,'input-title-label.png')),
  criteria:png(path.join(dir,'input-criteria-label.png')),role:png(path.join(dir,'input-role-unselected.png')),save:png(path.join(dir,'input-save-disabled.png'))};}
if(require.main===module) {
  try{const r=plan(png(process.argv[2]),load(process.argv[3]),Number(process.argv[4]),Number(process.argv[5]),process.argv[6]);console.log(JSON.stringify(r));process.exitCode=r.matched?0:1;}
  catch(e){console.log(JSON.stringify({matched:false,reason:e.message,point:null}));process.exitCode=1;}
}
module.exports={plan,load};
