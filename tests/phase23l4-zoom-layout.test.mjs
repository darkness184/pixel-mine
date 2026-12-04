import test from 'node:test';
import assert from 'node:assert/strict';
import * as desktop from '../mods/pixel-mine/desktop-controls.js';
import { computeStageDimensions, computeWorldHudBounds } from '../mods/pixel-mine/world-ui-layout.js';
import { cardLayout } from '../mods/pixel-mine/card-theme.js';

test('23L.4: native window measurements become layout units once, independent of Windows DPI', () => {
  assert.equal(typeof desktop.layoutSize, 'function');
  for (const zoom of [.5,.7,.8,.9,1,1.1,1.2,1.5,2.2]) {
    const size = desktop.layoutSize({width: 381*zoom, height: 480*zoom}, zoom);
    assert.ok(Math.abs(size.width-381)<1e-8);
    const stage = computeStageDimensions({measuredBox:size});
    assert.equal(stage.width,381);
    assert.equal(stage.height,480);
    const hud=computeWorldHudBounds(stage.width,stage.height);
    assert.equal(hud.crosshair.x+hud.crosshair.w,373);
    assert.deepEqual(cardLayout(size.width-8,3),cardLayout(373,3));
  }
});
test('23L.4: pointer position, local position and bounds share the camera coordinate system', () => {
  assert.equal(typeof desktop.layoutPointerEvent, 'function');
  const raw={position:{x:280,y:210},local_position:{x:70,y:140},bounds:{x:210,y:70,width:266.7,height:336},delta:{y:120},modifiers:{control:true}};
  const event=desktop.layoutPointerEvent(raw,.7);
  assert.equal(event.position.x,400);
  assert.equal(event.local_position.x,100);
  assert.ok(Math.abs(event.bounds.width-381)<1e-8);
  assert.equal(event.delta,raw.delta);
  assert.equal(raw.position.x,280);
  assert.equal(desktop.layoutPointerEvent(null,.7),null);
  assert.deepEqual(desktop.layoutSize({width:381,height:480},NaN),{width:381,height:480});
});
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
test('23L.4: short measured viewport is authoritative for stage, camera and nonoverlapping HUD', () => {
  const dims=computeStageDimensions({measuredBox:{width:336,height:74}});
  assert.equal(dims.height,74);
  const stage=new WorldStageController();stage.sync({space:'s',keys:[],width:336,height:74});
  assert.equal(stage.camera.viewHeight,74);
  const hud=computeWorldHudBounds(336,74);
  assert.ok(hud.map.y+hud.map.h <= hud.shelf.y);
  assert.ok(hud.zoom.y+hud.zoom.h <= hud.crosshair.y);
  assert.ok(hud.crosshair.y+hud.crosshair.h<=74);
});
import { computeBackgroundLayout } from '../mods/pixel-mine/world-background.js';
test('23L.4: viewport background rectangles cover every exposed margin at native zoom levels', () => {
  for (const zoom of [.5,.7,.8,.9,1,1.1,1.2,1.5,2.2]) for (const cameraZoom of [.25,.5,1]) {
    const dims=computeStageDimensions({measuredBox:desktop.layoutSize({width:336*zoom,height:164},zoom)});
    const stage=new WorldStageController();stage.sync({space:'s',keys:['a'],...dims});stage.setZoom(cameraZoom);
    const cam=stage.camera, bg=computeBackgroundLayout(cam);
    const rectangles=[...bg.fills,{left:cam.offsetX,top:cam.offsetY,width:cam.mapW,height:cam.mapH}];
    for (const x of [0,dims.width/2,dims.width-1]) for (const y of [0,dims.height/2,dims.height-1]) {
      assert.ok(rectangles.some(r=>x>=r.left&&x<r.left+r.width&&y>=r.top&&y<r.top+r.height), `${zoom}/${cameraZoom} uncovered ${x},${y}`);
    }
    const before=stage.zoom;stage.sync({space:'s',keys:['a'],width:dims.width,height:dims.height+3});assert.equal(stage.zoom,before);
  }
});
