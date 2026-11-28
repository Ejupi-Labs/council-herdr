const path=require('node:path'),{png,score}=require('./visual-plan.cjs');
const positions={title:[78,140,230,22],heading:[94,193,105,22],role:[92,278,150,36],revision:[350,227,145,37],
 actor:[92,358,95,22],confirm:[94,427,142,28],cancel:[245,427,76,28]};
function load(dir){return {...Object.fromEntries(Object.keys(positions).map(k=>[k,png(path.join(dir,`delegate-${k==='actor'?'actor-label':k}.png`))])),revisionValue:png(path.join(dir,'delegate-revision-value.png')),roleValue:png(path.join(dir,'delegate-role-value.png'))};}
function plan(frame,t,x,y,control){
 if(frame.width!==1024||frame.height!==681||!Number.isFinite(x)||!Number.isFinite(y)||control!=='Actor field')return {matched:false,reason:'unexpected_geometry_or_control',point:null};
 const scores={};for(const [name,[px,py,w,h]] of Object.entries(positions)){if(!t[name]||t[name].width!==w||t[name].height!==h)return {matched:false,reason:'template_geometry',point:null};if(name!=='revision')scores[name]=score(frame,t[name],px,py)}
 const revisions=[];for(let px=320;px<=390;px++){const value=score(frame,t.revision,px,227);if(value<=3)revisions.push({x:px,score:value})}
 if(revisions.length!==1)return {matched:false,reason:'revision_nonunique_or_missing',revisionCandidates:revisions.length,scores,point:null};
 scores.revision=revisions[0].score;
 if(!t.revisionValue||t.revisionValue.width!==12||t.revisionValue.height!==14)return {matched:false,reason:'revision_template_geometry',point:null};
 scores.revisionValue=score(frame,t.revisionValue,revisions[0].x+6,249);
 if(scores.revisionValue>1)return {matched:false,reason:'revision_value_mismatch',scores,point:null};
 if(!t.roleValue||t.roleValue.width!==70||t.roleValue.height!==16)return {matched:false,reason:'role_template_geometry',point:null};
 scores.roleValue=score(frame,t.roleValue,92,299);
 if(scores.roleValue>1)return {matched:false,reason:'role_value_mismatch',scores,point:null};
 if(Object.values(scores).some(v=>v>3))return {matched:false,reason:'delegate_anchor_mismatch',scores,point:null};
 return {matched:true,scores,revisionX:revisions[0].x,local:[500,399],origin:[x,y],point:[x+500,y+399]};
}
if(require.main===module){try{const r=plan(png(process.argv[2]),load(process.argv[3]),Number(process.argv[4]),Number(process.argv[5]),process.argv[6]);console.log(JSON.stringify(r));process.exitCode=r.matched?0:1}catch(e){console.log(JSON.stringify({matched:false,reason:e.message,point:null}));process.exitCode=1}}
module.exports={plan,load,positions};
