const {png}=require('./visual-plan.cjs'),input=require('./visual-input-plan.cjs'),delegate=require('./visual-delegate-plan.cjs');
function verify(frame,dir,control,data){
 if(!data||!Array.isArray(data.point)||data.point.length!==2||!data.rect||!Array.isArray(data.origin)||data.origin.length!==2||
    data.windowOwned!==true||data.windowBoundsUnchanged!==true||data.frontmost!==true||data.hitTargetTwice!==true||data.cachedOwnerVerified!==true)
  return {matched:false,reason:'ownership_or_metadata_missing'};
 const [x,y]=data.point,r=data.rect;
 if(![x,y,r.x,r.y,r.width,r.height,...data.origin].every(Number.isFinite)||r.width<=0||r.height<=0||
    x<r.x||x>=r.x+r.width||y<r.y||y>=r.y+r.height)return {matched:false,reason:'point_outside_verified_field'};
 const form=control==='Actor field'?delegate:input;
 const p=form.plan(frame,form.load(dir),data.origin[0],data.origin[1],control);
 if(!p.matched||p.point[0]!==x||p.point[1]!==y)return {matched:false,reason:'fresh_form_mismatch'};
 return {matched:true,control,pointVerified:true,windowOwned:true,hitTargetTwice:true,frontmost:true};
}
if(require.main===module){try{const result=verify(png(process.argv[2]),process.argv[3],process.argv[4],JSON.parse(process.argv[5]));console.log(JSON.stringify(result));process.exitCode=result.matched?0:1}catch(e){console.log(JSON.stringify({matched:false,reason:e.message}));process.exitCode=1}}
module.exports={verify};
