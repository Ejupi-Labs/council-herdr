const command = process.argv[2];
const sessionId = 'wi-job-fixture';
if (command === 'work-item') {
  console.log(JSON.stringify({item:{id:'wi-fixture',title:'macOS native checkpoint',roleId:'verifier',
    criteria:['Name the first heading.','Give a concrete next action.'],lifecycle:{revision:2},state:'result_ready',
    job:{sessionId,linked:true,deliveryState:'acknowledged',outcome:'completed',address:'t4'},
    nextAction:'Review the handoff against the acceptance criteria.',result:{source:'terminal_screen',captureScope:'history',
      output:'Heading: # macOS Native Checkpoint\nNext action: compare the heading with the saved criteria.'}}}));
} else if (command === 'status') {
  console.log(JSON.stringify({sessionId,state:'completed',deliveryState:'acknowledged',participant:{address:'t4',power:'off'},worker:{address:'t3'}}));
} else if (command === 'result') {
  console.log(JSON.stringify({sessionId,ready:true,turn:2}));
} else process.exit(2);
