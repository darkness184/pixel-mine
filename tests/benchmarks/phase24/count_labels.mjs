// Counted test-only clones; timings come from uninstrumented modules instead.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {captured,decode,synthetic} from '../../fixtures/phase24b2/fixtures.mjs';
const out=process.argv[2];if(!out)throw Error('Fresh output required');mkdirSync(out);
const paths={original:'tests/reference/world-ui-layout-rc5.mjs',optimized:'mods/pixel-mine/world-ui-layout.js'};
const modules={};
for(const [name,path] of Object.entries(paths)){
 let s=readFileSync(path,'utf8');
 const inject=(a,b)=>{assert.ok(s.includes(a),a);s=s.replace(a,b);};
 inject('function rectOverlapArea(a, b, pad = 2) {','function rectOverlapArea(a, b, pad = 2) { globalThis.__lc.areaChecks++;');
 inject('const tryPlace = (item, mode, w, h, avoidRects) => {','const tryPlace = (item, mode, w, h, avoidRects) => { globalThis.__lc.placementAttempts++;');
 inject('for (let x = minX; x <= endX; x += stepX) {','for (let x = minX; x <= endX; x += stepX) { globalThis.__lc.radialCandidates++;');
 inject('const dist = anchorDistanceOf(rect, pos);','const dist = (globalThis.__lc.distanceCalls++, anchorDistanceOf(rect, pos));');
 if(name==='original'){
  inject('          const rect = { x, y, w, h };','          globalThis.__lc.radialRectAllocations++; const rect = { x, y, w, h };');
  inject('          const dist = anchorDistanceOf(rect, pos);','          const dist = (globalThis.__lc.distanceCalls++, anchorDistanceOf(rect, pos));');
  inject('          if (hudBounds.some(', '          globalThis.__lc.radialClosureAllocations++; if (hudBounds.some(');
  inject('          if (avoidRects.some(', '          globalThis.__lc.radialClosureAllocations++; if (avoidRects.some(');
 }else{
  inject('const ix = Math.min(right, b[1]) - Math.max(left, b[0]);','globalThis.__lc.hudIntervalChecks++; const ix = Math.min(right, b[1]) - Math.max(left, b[0]);');
  inject('const other = avoidRects[i], b = placedGeometry[i];','globalThis.__lc.weightedAreaChecks++; const other = avoidRects[i], b = placedGeometry[i];');
  inject('const padded = r => [r.x - 2, r.x + r.w + 2, r.y - 2, r.y + r.h + 2];','const padded = r => (globalThis.__lc.geometryArrays++, [r.x - 2, r.x + r.w + 2, r.y - 2, r.y + r.h + 2]);');
  inject('const geometry = hudGeometry.concat(placedGeometry)', 'globalThis.__lc.radialSearches++; const geometry = hudGeometry.concat(placedGeometry)');
  inject('const bounds = geometry[i];','globalThis.__lc.rowYChecks++; const bounds = geometry[i];');
  inject('          const left = x - 2, right = x + w + 2;','          globalThis.__lc.sweepQueries++; const left = x - 2, right = x + w + 2;');
  inject('while (first < row.length && row[first][1] <= left) first++;','while (first < row.length && row[first][1] <= left) {globalThis.__lc.sweepAdvances++; first++;}');
  inject('const dist = Math.hypot(x + w / 2 - pos.screenX, y + h / 2 - pos.screenY);','const dist = (globalThis.__lc.distanceCalls++, Math.hypot(x + w / 2 - pos.screenX, y + h / 2 - pos.screenY));');
 }
 const p=out+'/'+name+'.mjs';writeFileSync(p,s);modules[name]=await import(pathToFileURL(resolve(p)));
}
const fixtures=[...captured.map((f,i)=>({name:'captured-'+i,...decode(f.input)})),...[1,8,16,20,24,28,32,64].map(n=>({name:'cluster-'+n,...synthetic(n,242002,'overlap','minimal')}))];
const rows=[];
for(const f of fixtures){let expected;for(const name of Object.keys(paths)){
 globalThis.__lc={areaChecks:0,hudIntervalChecks:0,weightedAreaChecks:0,placementAttempts:0,radialCandidates:0,distanceCalls:0,radialRectAllocations:0,radialClosureAllocations:0,geometryArrays:0,radialSearches:0,rowYChecks:0,sweepQueries:0,sweepAdvances:0};
 const result=modules[name].layoutStageLabels(f.projected,f.workers,f.options);
 if(name==='original')expected=result;else assert.deepEqual([...result],[...expected]);
 rows.push({fixture:f.name,agents:f.projected.length,variant:name,...globalThis.__lc});
}}
writeFileSync(out+'/counts.json',JSON.stringify({scope:'Output-equivalent counted clones. Allocation-site executions only, not heap bytes or GC measurements. Area checks are exact weighted rectangle intersections; optimized rowYChecks/sweepQueries are separate exact interval tests.',rows},null,2)+'\n');
console.log(JSON.stringify(rows.filter(r=>r.fixture==='captured-0')));
