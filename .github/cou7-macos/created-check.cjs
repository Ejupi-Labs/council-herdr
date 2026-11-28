function validate(list,shown,project) {
 const rows=list?.items;
 if(list?.success!==true||!Array.isArray(rows)||rows.length!==1||!Array.isArray(list.errors)||list.errors.length!==0||
    shown?.success!==true||!shown.item||typeof project!=='string'||list.project!==project||shown.project!==project)
  return {pass:false,reason:'missing_or_nonunique'};
 const item=shown.item,validId=/^wi-[a-z0-9][a-z0-9-]{0,59}$/.test(item.id??'');
 const valid=validId&&rows[0].id===item.id&&item.title==='macOS native checkpoint'&&item.roleId==='verifier'&&
  JSON.stringify(item.criteria)===JSON.stringify(['Name the first heading.','Give a concrete next action.'])&&
  item.state==='draft'&&item.lifecycle?.revision===1&&item.job===null;
 return valid?{pass:true,id:item.id,revision:item.lifecycle.revision,title:item.title,roleId:item.roleId,
  criteria:item.criteria,state:item.state,projectMatches:true,jobAbsent:true}:{pass:false,reason:'item_mismatch'};
}
module.exports={validate};
