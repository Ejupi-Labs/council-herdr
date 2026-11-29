const path=require('node:path'),{png,score}=require('./visual-plan.cjs');
const positions={heading:[78,274,110,22],title:[92,491,200,22],next:[92,546,330,22],button:[93,575,126,31]};
function plan(frame,templates,x,y){
 if(frame.width!==1024||frame.height!==681||!Number.isFinite(x)||!Number.isFinite(y))return {matched:false,reason:'unexpected_geometry',point:null};
 const scores={};for(const [name,[px,py,w,h]] of Object.entries(positions)){
  if(!templates[name]||templates[name].width!==w||templates[name].height!==h)return {matched:false,reason:'template_geometry',point:null};
  scores[name]=score(frame,templates[name],px,py);
 }
 if(Object.values(scores).some(v=>v>3))return {matched:false,reason:'item_list_anchor_mismatch',scores,point:null};
 return {matched:true,scores,local:[156,590],origin:[x,y],point:[x+156,y+590]};
}
function load(dir){return Object.fromEntries(Object.keys(positions).map(k=>[k,png(path.join(dir,`reopened-${k}.png`))]));}
if(require.main===module){try{const r=plan(png(process.argv[2]),load(process.argv[3]),Number(process.argv[4]),Number(process.argv[5]));console.log(JSON.stringify(r));process.exitCode=r.matched?0:1}catch(e){console.log(JSON.stringify({matched:false,reason:e.message,point:null}));process.exitCode=1}}
module.exports={plan,load};
