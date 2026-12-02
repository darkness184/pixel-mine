import test from 'node:test';
import assert from 'node:assert/strict';
import { PersonalityStore } from '../mods/pixel-mine/world-personality.js';
test('23I: unchanged customization does not write; reset is deterministic and persistent', () => {
 const data = new Map(); let writes = 0;
 const store = new PersonalityStore({read:k=>data.get(k),write:(k,v)=>{writes++;data.set(k,v);}});
 store.ensureInitialized('custom-ninth');
 store.customize('custom-ninth', {trait:'calm'});
 const before = writes;
 store.customize('custom-ninth', {trait:'calm'});
 assert.equal(writes,before);
 const reset = store.reset('custom-ninth');
 assert.equal(reset.ok,true);
 assert.equal(reset.profile.customized,false);
 const afterReset=writes; store.reset('custom-ninth'); assert.equal(writes,afterReset);
 assert.deepEqual(new PersonalityStore({read:k=>data.get(k)}).get('custom-ninth'),reset.profile);
});
test('23I: future schema cannot be overwritten by reroll or edit before a read', () => {
 let writes=0;
 const store=new PersonalityStore({read:()=>({version:99}),write:()=>writes++});
 assert.equal(store.reroll('custom-ninth').ok,false);
 assert.equal(store.customize('custom-ninth',{trait:'calm'}).ok,false);
 assert.equal(writes,0);
});

import { REACTION_CATALOG, resolveReactionAsset } from '../mods/pixel-mine/world-reactions.js';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('23I: ninth character uses only own standard sheets for all shared reactions', () => {
 for (const reaction of Object.values(REACTION_CATALOG)) {
  const asset=resolveReactionAsset(reaction, {interactSheet:false});
  assert.equal(asset.mode,'fallback');
  assert.ok(['atlas.png','walk.png'].includes(asset.sheet));
 }
});
test('23I: authoring validator accepts exported profiles and rejects bad values and conflicting zones', () => {
 const dir=mkdtempSync(join(tmpdir(),'pm23i-profile-'));
 try {
  const store=new PersonalityStore();
  const profile=store.ensureInitialized('thunder').profile;
  const file=join(dir,'profile.json');
  const check=raw=>{
   writeFileSync(file,JSON.stringify(raw));
   return spawnSync('python',['scripts/validate-character.py','--character','thunder','--personality-profile',file],{encoding:'utf8'});
  };
  assert.equal(check(profile).status,0);
  for (const patch of [{trait:'invented'},{version:99},{favoriteZones:['missing']},{favoriteZones:['torii-left-pillar']},{favoriteZones:['wooden-dock'],dislikedZones:['wooden-dock']}]) {
   const result=check({...profile,...patch});
   assert.equal(result.status,1,result.stdout+result.stderr);
   assert.match(result.stdout,/Personality/);
  }
 } finally {rmSync(dir,{recursive:true,force:true});}
});

import { readFileSync } from 'node:fs';
test('23I: optional interaction asset discovery follows the registered roster', () => {
 const source=readFileSync('mods/pixel-mine/main.js','utf8');
 assert.match(source.slice(source.indexOf('  prepareInteractAssets(cx) {'),source.indexOf('  prepareOcclusionAssets(cx) {')), /ids: ROSTER.map/);
});
