import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreOpaqueLayout } from '../mods/pixel-mine/desktop-controls.js';

test('23L.6: restore partial terminal opacity and custom RGBA without changing RGB, theme or unrelated settings',()=>{
 const input={id:'root',theme:{light:'custom-light',dark:'custom-dark'},colors:{accent:'#badbad80'},background:'#AABBCC70',window_blur:true,terminal_opacity:.45,children:[{id:'sidebar',background:'#44556680',size:{px:418}}]};
 const copy=JSON.stringify(input),r=restoreOpaqueLayout(input,{canvas:'#111111',chrome:'#222222'});
 assert.equal(r.layout.terminal_opacity,1);assert.equal(r.layout.background,'#AABBCC');assert.equal(r.layout.children[0].background,'#445566');assert.deepEqual(r.layout.theme,input.theme);assert.deepEqual(r.layout.colors,input.colors);assert.deepEqual(r.layout.children[0].size,input.children[0].size);assert.equal(JSON.stringify(input),copy);
 assert.equal(restoreOpaqueLayout(r.layout,{canvas:'#111111',chrome:'#222222'}).changed,false);
});
test('23L.6: already opaque explicit values are not cleanup work',()=>{
 const opaque={background:'#112233ff',window_blur:false,terminal_opacity:1,children:[{id:'sidebar',background:'#abcdef'}]};
 assert.equal(restoreOpaqueLayout(opaque,{}).changed,false);
});
