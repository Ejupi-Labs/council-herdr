import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { startCollector } from './collector-client.mjs';
const script=fileURLToPath(new URL('./testdata/fake-collector.mjs',import.meta.url));
for(const [mode,expectedArm,expectedPass] of [['one',true,true],['duplicate',true,false],['no_armed',false,false]]){
 const client=startCollector({node:process.execPath,script,args:[mode],armDeadlineMs:3000}),armed=await client.armed,result=await client.completed;
 assert.equal(armed,expectedArm);assert.equal(client.running(),false);assert.equal(result.records.find(x=>x.stage==='delivery_verdict')?.value.pass??false,expectedPass);
}
const held=startCollector({node:process.execPath,script,args:['held'],armDeadlineMs:3000});
assert.equal(await held.armed,true);assert.equal(held.running(),true);held.cancel();await held.completed;assert.equal(held.running(),false);
console.log(JSON.stringify({scope:'synthetic_child_processes',armedBeforeSend:true,duplicateAndMissingArmRejected:true,ownedObserverCancellation:true,realDelivery:false}));
