export async function armCreated(){
 let active=true;
 const value=process.env.COU7_FAKE_SCENARIO==='readback_uncertain' ? {pass:false,reason:'missing_or_nonunique',observation:'simulated'} :
   {pass:true,id:'wi-synthetic',revision:1,observation:'simulated',title:'macOS native checkpoint',roleId:'verifier',
    criteria:['Name the first heading.','Give a concrete next action.'],state:'draft',projectMatches:true,jobAbsent:true};
 const result=Promise.resolve(value);
 return {result,active:()=>active,cancel:()=>{active=false}};
}
