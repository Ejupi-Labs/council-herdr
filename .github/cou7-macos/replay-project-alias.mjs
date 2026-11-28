import assert from 'node:assert/strict';
import { folderKey } from '../../herdr/mods/council/work-item-actions.js';
const lexical='/tmp/cou7-synthetic/project',physical='/private/tmp/cou7-synthetic/project';
assert.notEqual(folderKey(lexical),folderKey(physical));
assert.equal(new Set([physical,physical].map(folderKey)).size,1);
console.log(JSON.stringify({scope:'offline_lexical_path_model',differentSpellingsAreDistinct:true,
  repeatedPhysicalSpellingDeduplicates:true,actualRunnerAlias:'requires_native_observation'}));
