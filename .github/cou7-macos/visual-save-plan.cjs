const {png,score}=require('./visual-plan.cjs'),{load}=require('./visual-input-plan.cjs');
const {compare}=require('./frame-stability.cjs');
function plan(frame,t,x,y) {
 if(frame.width!==1024||frame.height!==681||!Number.isFinite(x)||!Number.isFinite(y))return {matched:false,reason:'unexpected_geometry',point:null};
 const scores={heading:score(frame,t.heading,116,285),title:score(frame,t.title,92,347),criteria:score(frame,t.criteria,92,414),role:score(frame,t.role,94,594)};
 const pixel=(x,y)=>{const i=(y*frame.width+x)*4;return [...frame.pixels.subarray(i,i+3)]};
 const blue=[[100,593],[120,593],[200,593],[230,593],[100,622],[200,622]].every(([x,y])=>{const [r,g,b]=pixel(x,y);return r>=20&&r<=45&&g>=85&&g<=110&&b>=195&&b<=220});
 const enabled=[[100,640],[110,640],[200,640],[110,654]].every(([x,y])=>{const [r,g,b]=pixel(x,y);return r>=23&&r<=31&&g>=23&&g<=31&&b>=26&&b<=34});
 if(scores.heading>3||scores.title>3||scores.criteria>3||scores.role>15||!blue||!enabled)
  return {matched:false,reason:'role_or_save_unconfirmed',scores,selectedRoleBorder:blue,saveEnabledAppearance:enabled,point:null};
 return {matched:true,scores,selectedRoleBorder:blue,saveEnabledAppearance:enabled,local:[155,648],origin:[x,y],point:[x+155,y+648]};
}
if(require.main===module){try{const frame=png(process.argv[2]),r=plan(frame,load(process.argv[3]),Number(process.argv[4]),Number(process.argv[5]));
 if(process.argv[6]){r.textStability=compare(png(process.argv[6]),frame);if(!r.textStability.stable){r.matched=false;r.reason='text_changed';r.point=null}}
 console.log(JSON.stringify(r));process.exitCode=r.matched?0:1}catch(e){console.log(JSON.stringify({matched:false,reason:e.message,point:null}));process.exitCode=1}}
module.exports={plan};
