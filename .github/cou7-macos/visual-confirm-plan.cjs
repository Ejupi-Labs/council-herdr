const {png}=require('./visual-plan.cjs'),delegate=require('./visual-delegate-plan.cjs'),{compare}=require('./actor-stability.cjs');
function plan(frame,baseline,dir,x,y){
 const form=delegate.plan(frame,delegate.load(dir),x,y,'Actor field'),stability=compare(baseline,frame);
 if(!form.matched||!stability.stable)return {matched:false,reason:'delegate_form_or_actor_changed',formMatched:form.matched,actorStability:stability,point:null};
 return {matched:true,scores:form.scores,revisionX:form.revisionX,actorStability:stability,local:[165,441],origin:[x,y],point:[x+165,y+441]};
}
if(require.main===module){try{const r=plan(png(process.argv[2]),png(process.argv[6]),process.argv[3],Number(process.argv[4]),Number(process.argv[5]));console.log(JSON.stringify(r));process.exitCode=r.matched?0:1}catch(e){console.log(JSON.stringify({matched:false,reason:e.message,point:null}));process.exitCode=1}}
module.exports={plan};
