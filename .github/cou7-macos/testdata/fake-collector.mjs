const mode=process.argv[2];
if(mode==='no_armed')process.exit(1);
if(mode==='on_confirm') {
 if(process.env.COU7_FAKE_SCENARIO==='collector_not_armed')process.exit(1);
 const {watch,existsSync}=await import('node:fs'),{dirname}=await import('node:path');
 const marker=process.env.COU7_FAKE_CONFIRM_MARKER;
 const check=()=>{if(!existsSync(marker))return;watcher.close();
  console.log(JSON.stringify({stage:'delivery_observation',value:{assignmentCount:1,expectedHeading:true,expectedNext:true,job:{sessionId:'wi-job-fixture'}}}));
  const pass=process.env.COU7_FAKE_SCENARIO!=='delivery_uncertain';console.log(JSON.stringify({stage:'delivery_verdict',value:{pass}}));process.exit(pass?0:1)};
 const watcher=watch(dirname(marker),check);
 console.log(JSON.stringify({stage:'collector_armed',value:{interface:'simulated'}}));check();
} else if(mode==='held'){
 const {watch}=await import('node:fs');const watcher=watch(process.cwd(),()=>{});
 process.on('SIGTERM',()=>{watcher.close();process.exit(0)});
 console.log(JSON.stringify({stage:'collector_armed',value:{interface:'simulated'}}));
} else {
console.log(JSON.stringify({stage:'collector_armed',value:{interface:'simulated'}}));
console.log(JSON.stringify({stage:'delivery_verdict',value:{pass:mode==='one'}}));
process.exit(mode==='one'?0:1);
}
