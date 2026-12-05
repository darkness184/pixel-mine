"""Generate benchmark-only A/B variants from the frozen test reference."""
from pathlib import Path
import argparse
from metrics import reserve_output
R=Path(__file__).resolve().parents[3]

def variants():
 original=(R/'tests/reference/world-ui-layout-rc5.mjs').read_text(encoding='utf-8')
 def edit(s,a,b):
  if a not in s:raise ValueError('Missing candidate anchor: '+a[:100])
  return s.replace(a,b,1)
 helper="""  // Geometry belongs only to this placement pass; preserve arithmetic order.
  const padded = r => [r.x - 2, r.x + r.w + 2, r.y - 2, r.y + r.h + 2];
  const hudGeometry = hudBounds.map(padded);
  const placedGeometry = placedRects.map(padded);
  const intersects = (a, b) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 0 &&
    Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 0;

"""
 a=edit(original,'  const results = new Map();',helper+'  const results = new Map();')
 a=edit(a,'    placedRects.push({ x: chosen.x, y: chosen.y, w: chosen.w, h: chosen.h, prio });','    placedRects.push({ x: chosen.x, y: chosen.y, w: chosen.w, h: chosen.h, prio });\n    placedGeometry.push(padded(placedRects[placedRects.length - 1]));')
 a=edit(a,'          if (hudBounds.some(b => rectOverlapArea(rect, b, 2) > 0)) continue;\n          if (avoidRects.some(b => rectOverlapArea(rect, b, 2) > 0)) continue;','          const geometry = padded(rect);\n          if (hudGeometry.some(b => intersects(geometry, b))) continue;\n          if (placedGeometry.some(b => intersects(geometry, b))) continue;')
 b=edit(a,'  const intersects = (a, b) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 0 &&\n    Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 0;','')
 start=b.index('          const rect = { x, y, w, h };',b.index('// Tight local radial'))
 end=b.index('          if (!localFree || dist < localFree.dist) {',start)
 b=b[:start]+"""          const dist = Math.hypot(x + w / 2 - pos.screenX, y + h / 2 - pos.screenY);
          if (dist > maxDist || (localFree && dist >= localFree.dist)) continue;
          const left = x - 2, right = x + w + 2, top = y - 2, bottom = y + h + 2;
          let blocked = false;
          for (let i = 0; i < hudGeometry.length; i++) {
            const bounds = hudGeometry[i];
            if (bounds[1] > bounds[0] && bounds[3] > bounds[2] &&
                right > bounds[0] && bounds[1] > left && bottom > bounds[2] && bounds[3] > top) {
              blocked = true; break;
            }
          }
          if (blocked) continue;
          for (let i = 0; i < placedGeometry.length; i++) {
            const bounds = placedGeometry[i];
            if (bounds[1] > bounds[0] && bounds[3] > bounds[2] &&
                right > bounds[0] && bounds[1] > left && bottom > bounds[2] && bounds[3] > top) {
              blocked = true; break;
            }
          }
          if (blocked) continue;
"""+b[end:]
 b2=edit(b,'          const dist = Math.hypot(x + w / 2 - pos.screenX, y + h / 2 - pos.screenY);\n          if (dist > maxDist || (localFree && dist >= localFree.dist)) continue;\n','')
 # Overlap tests are pure. Blocked points cannot win, so their distance is unused.
 b2=edit(b2,'          if (blocked) continue;\n          if (!localFree || dist < localFree.dist) {','          if (blocked) continue;\n          const dist = Math.hypot(x + w / 2 - pos.screenX, y + h / 2 - pos.screenY);\n          if (dist > maxDist || (localFree && dist >= localFree.dist)) continue;\n          if (!localFree || dist < localFree.dist) {')
 c=edit(a,'  const results = new Map();','  const byLeft = (a, b) => a[0] - b[0];\n  const results = new Map();')
 start=c.index('      for (let y = minY;',c.index('// Tight local radial'))
 end=c.index('          if (!localFree || dist < localFree.dist) {',start)
 c=c[:start]+'''      // Exact row projection: include every padded rectangle intersecting this
      // candidate row, then sweep its horizontal intervals in candidate order.
      // No quantization, cross-frame state or change to weighted candidate scoring.
      const geometry = hudGeometry.concat(placedGeometry).sort(byLeft);
      const row = [];
      for (let y = minY; y <= endY; y += stepY) {
        const top = y - 2, bottom = y + h + 2;
        row.length = 0;
        for (let i = 0; i < geometry.length; i++) {
          const bounds = geometry[i];
          if (bounds[1] > bounds[0] && bounds[3] > bounds[2] &&
              bottom > bounds[2] && bounds[3] > top) row.push(bounds);
        }
        let first = 0;
        for (let x = minX; x <= endX; x += stepX) {
          const left = x - 2, right = x + w + 2;
          while (first < row.length && row[first][1] <= left) first++;
          if (first < row.length && right > row[first][0]) continue;
          const dist = Math.hypot(x + w / 2 - pos.screenX, y + h / 2 - pos.screenY);
          if (dist > maxDist || (localFree && dist >= localFree.dist)) continue;
'''+c[end:]
 # A's general intersection helper is unnecessary after the exact row sweep.
 c=edit(c,'  const intersects = (a, b) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 0 &&\n    Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 0;','')
 c=edit(c,'hudGeometry.concat(placedGeometry).sort(byLeft)','hudGeometry.concat(placedGeometry).filter(b => b[1] > b[0] && b[3] > b[2]).sort(byLeft)')
 jump=edit(c,'          if (first < row.length && right > row[first][0]) continue;', '''          if (first < row.length && right > row[first][0]) {
            // Every remaining lattice point before this interval's right edge
            // is blocked by that same rectangle. Skip only proven collisions.
            const skip = Math.floor((row[first][1] + 2 - x) / stepX);
            if (skip > 1) x += (skip - 1) * stepX;
            continue;
          }''')
 hud='''export function avoidWorldHud(rect, bounds, width, height, geometry = null) {
  const regions = geometry ?? bounds.flatMap(b => [[b.x - 2, b.x + b.w + 2, b.y - 2, b.y + b.h + 2]]);
  const blocked = (x, y) => {
    const left = x - 2, right = x + rect.w + 2, top = y - 2, bottom = y + rect.h + 2;
    for (let i = 0; i < regions.length; i++) {
      const b = regions[i];
      const ix = Math.min(right, b[1]) - Math.max(left, b[0]);
      if (ix <= 0) continue;
      const iy = Math.min(bottom, b[3]) - Math.max(top, b[2]);
      if (iy > 0 && ix * iy) return true;
    }
    return false;
  };
  if (!blocked(rect.x, rect.y)) return rect;
  const maxX = width - rect.w - 4;
  const maxY = height - rect.h - 4;
  if (maxX < 4 || maxY < 4) return null;
  const xChoices = [rect.x, ...bounds.flatMap(b => [b.x - rect.w - 4, b.x + b.w + 4])].map(x => clamp(x, 4, maxX));
  const yChoices = [rect.y, ...bounds.flatMap(b => [b.y - rect.h - 4, b.y + b.h + 4])].map(y => clamp(y, 4, maxY));
  let nearest = null;
  let distance = Infinity;
  for (const x of xChoices) {
    for (const y of yChoices) {
      const shift = (x - rect.x) ** 2 + (y - rect.y) ** 2;
      // A tie or farther candidate cannot replace the current nearest result.
      if (shift >= distance || blocked(x, y)) continue;
      nearest = { ...rect, x, y };
      distance = shift;
    }
  }
  return nearest;
}
'''
 d=jump[:jump.index('export function avoidWorldHud(')]+hud+jump[jump.index('\nfunction rectOverlapArea('):]
 d=edit(d,'avoidWorldHud(clamped, hudBounds, stageWidth, stageHeight)','avoidWorldHud(clamped, hudBounds, stageWidth, stageHeight, hudGeometry)')
 d=edit(d,'hudBounds.map(padded)','hudBounds.filter(() => true).map(padded)')
 d=edit(d,'      for (const other of avoidRects) {\n        const area = rectOverlapArea(rect, other, 2);', '''      const left = rect.x - 2, right = rect.x + rect.w + 2;
      const top = rect.y - 2, bottom = rect.y + rect.h + 2;
      for (let i = 0; i < avoidRects.length; i++) {
        const other = avoidRects[i], b = placedGeometry[i];
        const ix = Math.min(right, b[1]) - Math.max(left, b[0]);
        if (ix <= 0) continue;
        const iy = Math.min(bottom, b[3]) - Math.max(top, b[2]);
        const area = iy <= 0 ? 0 : ix * iy;''')
 return {'original':original,'A-geometry':a,'B-scalar':b,'B-check-first':b2,'C-row-sweep':c,'C-interval-jump':jump,'D-hud':d}

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--output',type=Path,required=True);a=ap.parse_args();reserve_output(a.output)
 for name,source in variants().items():(a.output/(name+'.mjs')).write_text(source,encoding='utf-8',newline='\n')

if __name__=='__main__':main()
