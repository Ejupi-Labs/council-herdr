function compare(a,b) {
 if(a.width!==1024||a.height!==681||b.width!==1024||b.height!==681)return {stable:false,reason:'unexpected_geometry'};
 let titleChanges=0,criteriaChanges=0,caretChanges=0;
 for(const [region,x1,y1,x2,y2] of [['title',93,369,933,403],['criteria',93,459,933,559]])
  for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++){
   const i=(y*a.width+x)*4,changed=[0,1,2,3].some(c=>a.pixels[i+c]!==b.pixels[i+c]);if(!changed)continue;
   if(region==='criteria'&&x===266&&y>=489&&y<=505)caretChanges++;
   else if(region==='title')titleChanges++;else criteriaChanges++;
  }
 return {stable:titleChanges===0&&criteriaChanges===0&&caretChanges<=17,titleChanges,criteriaChanges,caretChanges};
}
module.exports={compare};
