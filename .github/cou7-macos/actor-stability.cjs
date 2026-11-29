function compare(a,b){
 if(a.width!==1024||a.height!==681||b.width!==1024||b.height!==681)return {stable:false,reason:'unexpected_geometry'};
 let changes=0,caretChanges=0;
 for(let y=382;y<416;y++)for(let x=93;x<933;x++){
  const i=(y*a.width+x)*4,changed=[0,1,2,3].some(c=>a.pixels[i+c]!==b.pixels[i+c]);if(!changed)continue;
  if((x===155||x===156)&&y>=390&&y<=406)caretChanges++;else changes++;
 }
 return {stable:changes===0&&caretChanges<=34,changes,caretChanges};
}
module.exports={compare};
