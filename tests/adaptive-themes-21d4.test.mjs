import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { PIXEL_MINE_THEME_FAMILIES as families, PIXEL_MINE_THEMES as variants, selectThemeFamily, setThemeAppearance, detectActivePixelMineTheme, themePickerMetrics, themePickerSize } from '../mods/pixel-mine/character-themes.js';

test('eight families map sixteen unique native variants including all nine legacy IDs', () => {
 assert.equal(families.length,8); assert.equal(variants.length,16);
 const ids=families.flatMap(f=>[f.variants.light,f.variants.dark]); assert.equal(new Set(ids).size,16);
 for(const id of ['pixel-mine','pixel-mine-sakura',...['thunder','golden','amber','lavender','nao-star','luna-moon','prism-hanfu'].map(id=>'pixel-mine-'+id)]) assert.ok(ids.includes(id));
 const sakura=families.find(f=>f.id==='sakura'); assert.deepEqual(sakura.variants,{dark:'pixel-mine',light:'pixel-mine-sakura'});
 for(const v of variants){const json=JSON.parse(fs.readFileSync(new URL('../themes/'+v.id+'.json',import.meta.url)));assert.equal(json.ansi.length,16);assert.equal(detectActivePixelMineTheme(json.colors),v.id);}
});
test('family switching configures both host slots and never writes appearance, including System',()=>{
 for(const family of families){ const calls=[]; assert.equal(selectThemeFamily(family.id,(...a)=>calls.push(a)),true); assert.deepEqual(calls,[['app.theme',{name:family.variants.light}],['app.theme',{name:family.variants.dark}]]); }
 assert.equal(selectThemeFamily('third-party',()=>assert.fail()),false);
});
test('appearance switching preserves family and unrelated settings; System deletes only appearance',async()=>{
 for(const f of families){let raw=JSON.stringify({appearance:'dark',sounds:{enabled:true},font_size:14});const calls=[];const host={read:async()=>raw,write:async(next,expected)=>{assert.equal(expected,raw);raw=next},run:(...a)=>calls.push(a)};
 for(const mode of ['light','dark','system']){await setThemeAppearance(mode,f.id,host);const value=JSON.parse(raw);assert.equal(value.appearance,mode==='system'?undefined:mode);assert.equal(value.font_size,14);assert.deepEqual(value.sounds,{enabled:true});assert.deepEqual(calls.slice(-2),[['app.theme',{name:f.variants.light}],['app.theme',{name:f.variants.dark}]]);}
 }
});
test('native third-party theme appearance switches do not select a Pixel Mine family',async()=>{
 let raw='{}';await setThemeAppearance('light',null,{read:async()=>raw,write:async(next)=>{raw=next},run:()=>assert.fail()});assert.equal(JSON.parse(raw).appearance,'light');
 assert.equal(detectActivePixelMineTheme({chrome:'#FAFAFA',accent:'#2563EB',surface:'#F0F0F0'}),null);
});
test('picker metrics fit normal two-column and short narrow fallback',()=>{
 assert.equal(themePickerMetrics(560,460).columns,2);assert.equal(themePickerMetrics(340,340).columns,1);
 assert.ok(themePickerMetrics(340,340).listHeight>80);
});

test('native Settings ID is authoritative for Active even with palette overrides',()=>{
 const dark=JSON.parse(fs.readFileSync(new URL('../themes/pixel-mine.json',import.meta.url))).colors;
 assert.equal(detectActivePixelMineTheme(dark,'third-party'),null);
 assert.equal(detectActivePixelMineTheme({chrome:'#000000'},'pixel-mine'),'pixel-mine');
});

test('invalid appearance settings do not select a family or overwrite data',async()=>{
 await assert.rejects(()=>setThemeAppearance('system','thunder',{read:async()=>'{bad',write:async()=>assert.fail(),run:()=>assert.fail()}));
 await assert.rejects(()=>setThemeAppearance('invalid','thunder',{read:async()=>assert.fail(),write:async()=>assert.fail(),run:()=>assert.fail()}));
});

test('native viewport bounds keep the picker within small windows',()=>{
 assert.deepEqual(themePickerSize({width:350,height:360}),{width:326,height:336});
 assert.deepEqual(themePickerSize({width:1280,height:820}),{width:560,height:460});
});
