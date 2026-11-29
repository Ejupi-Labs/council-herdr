const args=process.argv.slice(2),i=args.indexOf('--project'),project=i>=0?args[i+1]:null;
const item={id:'wi-synthetic',title:'macOS native checkpoint',roleId:'verifier',criteria:['Name the first heading.','Give a concrete next action.'],
 state:'draft',lifecycle:{revision:1},job:null};
if(process.env.COU7_FAKE_CONFIRM_MARKER && require('node:fs').existsSync(process.env.COU7_FAKE_CONFIRM_MARKER)) {
 item.state='result_ready';item.lifecycle.revision=2;item.job={linked:true,sessionId:'wi-job-fixture',deliveryState:'acknowledged',outcome:'completed'};
 item.result={source:'terminal_screen',output:'Heading: # macOS Native Checkpoint\nNext action: compare the heading with the saved criteria.'};
 item.nextAction='Review the handoff against the acceptance criteria.';
}
if(args[0]==='work-item'&&args[1]==='list')console.log(JSON.stringify({success:true,project,items:[{id:item.id}],errors:[]}));
else if(args[0]==='work-item'&&args[1]==='show')console.log(JSON.stringify({success:true,project,item}));
else process.exit(1);
