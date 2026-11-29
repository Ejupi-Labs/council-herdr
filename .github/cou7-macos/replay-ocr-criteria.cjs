const assert=require('node:assert/strict'),{evaluate}=require('./ocr-criteria.cjs');
const title=['macOS native checkpoint'],criteria=['Name the first heading.','Give a concrete next action.'];
assert.equal(evaluate(title,criteria).pass,true);
for(const [a,b] of [[[],criteria],[title,criteria.slice(0,1)],[title,criteria.slice().reverse()],
 [['macOS native checkpoin'],criteria],[title,['Name the first heading','Give a concrete next action.']],
 [title,[...criteria,'unexpected']], [null,criteria]])assert.equal(evaluate(a,b).pass,false);
console.log(JSON.stringify({scope:'simulated_OCR_lines_only',exactPositive:true,missingReorderedAndAlteredRejected:true,nativeOCR:'not_yet_tested'}));
