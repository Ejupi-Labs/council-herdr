const assert=require('node:assert/strict'),{validate}=require('./created-check.cjs');
const item={id:'wi-synthetic',title:'macOS native checkpoint',roleId:'verifier',criteria:['Name the first heading.','Give a concrete next action.'],
 state:'draft',lifecycle:{revision:1},job:null},project='/synthetic/project',list={success:true,project,items:[{id:item.id}],errors:[]},shown={success:true,project,item};
assert.deepEqual(validate(list,shown,project),{pass:true,id:item.id,revision:1,title:item.title,roleId:item.roleId,
 criteria:item.criteria,state:'draft',projectMatches:true,jobAbsent:true});
for(const [l,s] of [[{...list,items:[]},shown],[{...list,items:[...list.items,...list.items]},shown],
 [{...list,errors:[{}]},shown],[list,{...shown,item:{...item,criteria:item.criteria.slice(0,1)}}],
 [list,{...shown,item:{...item,roleId:'other'}}],[list,{...shown,item:{...item,job:{}}}],
 [list,{...shown,item:{...item,lifecycle:{revision:2}}}],[{...list,project:'/other'},shown]])assert.equal(validate(l,s,project).pass,false);
console.log(JSON.stringify({scope:'simulated_CLI_envelopes',matchingSingleDraft:true,ambiguousAndMismatchedRejected:true,actualUISave:false}));
