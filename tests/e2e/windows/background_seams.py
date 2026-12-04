"""Pixel regression detector for narrow dark cracks in exposed World background.
Scans the full viewport width. Excludes foreground artwork/actors/HUD, not arbitrary
x positions or the known defect columns. Requires a sustained, narrow two-sided
luminance trough close to the actual backdrop fill colors, avoiding waves/stars.
"""
from PIL import Image
import math

FILLS=((11,12,40),(7,22,59))

def foreground_masks(row):
    zoom=row['globalZoom'];dpi=row['dpiScale'];b=row['windowCanvasBounds'];scale=zoom*dpi
    def rect(x,y,w,h,pad=0):
        return ((b['x']+x*zoom)*dpi-pad,(b['y']+y*zoom)*dpi-pad,
                (b['x']+(x+w)*zoom)*dpi+pad,(b['y']+(y+h)*zoom)*dpi+pad)
    masks=[];layers=row.get('layers') or {};p=layers.get('panorama') or {}
    if p.get('usePanorama'):
        # Keep the external image boundaries under inspection.
        masks.append(rect(p['left']+2,p['top']+2,max(0,p['width']-4),max(0,p['height']-4)))
    else:
        c=row['camera'];masks.append(rect(c['offsetX']+2,c['offsetY']+2,1536*c['scale']-4,1024*c['scale']-4))
    for h in (layers.get('hud') or {}).values():masks.append(rect(h['x'],h['y'],h['w'],h['h'],4*scale))
    c=row['camera'];s=c['scale']
    masks.append(rect(c['offsetX']+928*s,c['offsetY']+1168*s,512*s,352*s,4*scale))
    for actor in row.get('projectedActors',[]):
        masks.append(rect(actor['screenX']-60,actor['screenY']-100,120,130))
    return masks

def detect_vertical_seams(image, viewport, masks=(), display_scale=1):
    im=image.convert('RGB');px=im.load();x0,y0,x1,y1=viewport
    reach=max(4,round(3*display_scale));x0=max(reach,math.ceil(x0)+3);x1=min(im.width-reach,math.floor(x1)-3)
    y0=max(0,math.ceil(y0)+3);y1=min(im.height,math.floor(y1)-3)
    minimum=max(12,round(12*display_scale));seams=[];tested=0
    def excluded(x,y):return any(a<=x<c and b<=y<d for a,b,c,d in masks)
    def luminance(rgb):return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]
    for x in range(x0,x1):
        run=0;start=0;best=0;best_start=0
        for y in range(y0,y1):
            center=px[x,y]
            # Palette proximity is only a candidate filter, never the sole seam criterion.
            dark=any(max(abs(center[i]-fill[i]) for i in range(3))<=12 for fill in FILLS)
            if dark and not excluded(x,y):
                tested+=1;left=px[x-reach,y];right=px[x+reach,y]
                trough=luminance(center)+6<min(luminance(left),luminance(right))
                if trough and not excluded(x-reach,y) and not excluded(x+reach,y):
                    if not run:start=y
                    run+=1
                    if run>best:best,best_start=run,start
                    continue
            run=0
        if best>=minimum:seams.append({'x':x,'y':best_start,'height':best,'width':1})
    # Adjacent pixels can represent one multi-pixel seam; merge only overlapping runs.
    merged=[]
    for seam in seams:
        if merged and seam['x']==merged[-1]['x']+merged[-1]['width'] and abs(seam['y']-merged[-1]['y'])<4:
            merged[-1]['width']+=1;merged[-1]['height']=max(merged[-1]['height'],seam['height'])
        else:merged.append(dict(seam))
    return {'seams':merged,'candidatePixelsChecked':tested,'minimumRunPx':minimum,'viewportPhysical':[x0,y0,x1,y1],
            'method':'sustained narrow two-sided luminance trough near backdrop fill; foreground/HUD masks'}

def analyze_capture(path,row):
    b=row['windowCanvasBounds'];dpi=row['dpiScale'];viewport=(b['x']*dpi,b['y']*dpi,(b['x']+b['width'])*dpi,(b['y']+b['height'])*dpi)
    return detect_vertical_seams(Image.open(path),viewport,foreground_masks(row),row['globalZoom']*dpi)
