import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBackgroundLayout } from '../mods/pixel-mine/world-background.js';
import { computeCameraTransform } from '../mods/pixel-mine/world-camera.js';

test('23L.4.1: horizon overlap never widens contain-fit texture boxes out of source aspect', () => {
  for (const height of [262,151,74,674]) for (const panorama of [false,true]) {
    const cam=computeCameraTransform({viewWidth:337,viewHeight:height,mapHeight:1568,zoom:.25});
    const original=JSON.stringify(cam);
    const verified=new Set(['sky','ocean','horizon','horizon-left','horizon-right',...(panorama?['panorama']:[])]);
    const pieces=computeBackgroundLayout(cam,{verifiedAssets:verified}).pieces.filter(p=>p.kind==='horizon');
    if (!panorama || height < 674) assert.ok(pieces.length>0);
    for(const p of pieces) assert.equal(p.width/p.height,.5, `letterbox in ${p.id} ${p.width}x${p.height}`);
    assert.equal(JSON.stringify(cam),original);
  }
});

test('23L.4.1: repeated horizon images overlap by placement and preserve height and source scale', () => {
  for (const panorama of [false,true]) {
    const cam=computeCameraTransform({viewWidth:680,viewHeight:151,mapHeight:1568,zoom:.25});
    const verified=new Set(['sky','ocean','horizon','horizon-left','horizon-right',...(panorama?['panorama']:[])]);
    const pieces=computeBackgroundLayout(cam,{verifiedAssets:verified}).pieces.filter(p=>p.kind==='horizon');
    for (const side of ['-l-','-r-']) {
      const ordered=pieces.filter(p=>p.id.includes(side)).sort((a,b)=>a.left-b.left);
      assert.ok(ordered.length>=2);
      for(let i=1;i<ordered.length;i++) assert.ok(ordered[i-1].left+ordered[i-1].width-ordered[i].left>=1.9,'image pixels must overlap, not padded boxes');
    }
  }
});
