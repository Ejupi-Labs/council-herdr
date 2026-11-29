function evaluate(title,criteria) {
 if(!Array.isArray(title)||!Array.isArray(criteria)||!title.every(x=>typeof x==='string')||!criteria.every(x=>typeof x==='string'))
  return {titleExact:false,criteriaExact:false,pass:false};
 const titleExact=title.length===1&&title[0].trim()==='macOS native checkpoint';
 const criteriaExact=criteria.length===2&&criteria[0].trim()==='Name the first heading.'&&criteria[1].trim()==='Give a concrete next action.';
 return {titleExact,criteriaExact,pass:titleExact&&criteriaExact};
}
if(require.main===module){try{const data=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));const r=evaluate(data.title,data.criteria);console.log(JSON.stringify(r));process.exitCode=r.pass?0:1}catch{console.log(JSON.stringify({titleExact:false,criteriaExact:false,pass:false}));process.exitCode=1}}
module.exports={evaluate};
