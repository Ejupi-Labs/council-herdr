const mode=process.argv[2];
if(mode==='no_armed')process.exit(1);
console.log(JSON.stringify({stage:'collector_armed',value:{interface:'simulated'}}));
console.log(JSON.stringify({stage:'delivery_verdict',value:{pass:mode==='one'}}));
process.exit(mode==='one'?0:1);
