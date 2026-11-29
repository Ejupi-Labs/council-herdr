const {png}=require('./visual-plan.cjs'),{plan,load}=require('./visual-delegate-plan.cjs'),{redact}=require('./redact-png.cjs');
function sanitize(source,dest,templates){
 const frame=png(source),view=plan(frame,load(templates),0,0,'Actor field');
 if(!view.matched||!Number.isInteger(view.revisionX))return {...redact(source,dest,244,900),matched:false,reason:view.reason||'delegate_form_unverified'};
 const right=view.revisionX-7;if(right<300||right>390)throw Error('delegate_path_bound_invalid');
 return {...redact(source,dest,244,right),matched:true,revisionX:view.revisionX};
}
if(require.main===module){try{console.log(JSON.stringify(sanitize(process.argv[2],process.argv[3],process.argv[4])))}catch(e){console.error(e.message);process.exitCode=1}}
module.exports={sanitize};
