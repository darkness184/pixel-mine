"""Deterministically compose the owner-specified 23M.4 poster. No generation.

python docs/media/rc5-poster/compose.py --repo . \
  --reference scratch/phase23/marketing-23m4/reference.png

Exact output reproduction requires the recorded Pillow version and font bytes.
The reference supplies decoration only; all three generated showcase regions
and the old footer are fully occluded before authentic UI assets are inserted.
"""
from __future__ import annotations
import argparse, hashlib, json, os, subprocess
from pathlib import Path
import PIL
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps

W,H=2560,1600
IDS=['thunder','golden','amber','lavender','sakura','nao-star','luna-moon','prism-hanfu']
MASKS=[(48,260,1602,1385),(1605,274,2518,805),(1605,800,2518,1455),(295,1380,2475,1485)]
BG=(13,8,29,255)
def sha(data):return hashlib.sha256(data).hexdigest().upper()
def save(im,path):im.convert('RGB').save(path,optimize=True,compress_level=9)

def build(repo:Path,reference:Path,out:Path):
 out.mkdir(parents=True,exist_ok=True)
 registry=json.loads(subprocess.check_output(['node','--input-type=module','-e',
  "import {PIXEL_MINE_THEMES,PIXEL_MINE_THEME_FAMILIES} from './mods/pixel-mine/character-themes.js';console.log(JSON.stringify({themes:PIXEL_MINE_THEMES,families:PIXEL_MINE_THEME_FAMILIES}))"],cwd=repo).decode('utf-8'))
 families={x['id']:x for x in registry['families']};themes={x['id']:x for x in registry['themes']}
 assert len(families)==8 and len(themes)==16
 sources={};placements=[]
 def source(path,role):
  p=repo/path;data=p.read_bytes();im=Image.open(p).convert('RGBA')
  sources[path]={'path':path,'sha256':sha(data),'bytes':len(data),'dimensions':im.size,'role':role}
  return im
 ref=Image.open(reference).convert('RGBA')
 sources['reference.png']={'path':'reference.png','originalLocation':'scratch/phase23/marketing-23m4/reference.png','sha256':sha(reference.read_bytes()),'bytes':reference.stat().st_size,'dimensions':ref.size,'role':'Owner-provided approved Sakura Neon design reference; decoration/branding only, not evidence of app functionality. All generated app regions masked.'}
 canvas=ref.resize((W,H),Image.Resampling.LANCZOS)
 # Opaque, square-corner masks cover every old screenshot/card/theme panel and
 # old footer. Rounded borders below never reveal the generated UI beneath.
 d=ImageDraw.Draw(canvas)
 for box in MASKS:d.rectangle(box,fill=BG)
 masked=canvas.copy()
 for box in MASKS:assert canvas.getpixel(((box[0]+box[2])//2,(box[1]+box[3])//2))==BG
 # Replace the old generated footer copy with a clean decorative water strip
 # sampled below all app panels/text in the owner reference, not a flat slab.
 waterCrop=(400,1000,1120,1040)
 canvas.paste(ref.crop(waterCrop).resize((2180,105),Image.Resampling.LANCZOS),(295,1380))
 fontPath=Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts/segoeuib.ttf'
 if not fontPath.exists():fontPath=Path('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
 assert fontPath.is_file(),'Pass a system with Segoe UI Bold or DejaVu Sans Bold installed.'
 def font(n):return ImageFont.truetype(str(fontPath),n)
 def label(text,xy,size=32,fill=(255,237,255,255),center=False):
  f=font(size);x,y=xy
  if center:x-=ImageDraw.Draw(canvas).textbbox((0,0),text,font=f)[2]/2
  g=Image.new('RGBA',(W,H));ImageDraw.Draw(g).text((x,y),text,font=f,fill=(255,36,214,255))
  canvas.alpha_composite(g.filter(ImageFilter.GaussianBlur(9)))
  ImageDraw.Draw(canvas).text((x,y),text,font=f,fill=fill)
 def panel(box,radius=30):
  glow=Image.new('RGBA',(W,H));gd=ImageDraw.Draw(glow)
  gd.rounded_rectangle(box,radius=radius,outline=(239,26,255,255),width=8)
  canvas.alpha_composite(glow.filter(ImageFilter.GaussianBlur(16)))
  canvas.alpha_composite(glow.filter(ImageFilter.GaussianBlur(5)))
  draw=ImageDraw.Draw(canvas)
  draw.rounded_rectangle(box,radius=radius,fill=(16,9,34,255),outline=(255,121,241,255),width=3)
 def paste_native(im,box,record):
  fit=ImageOps.contain(im,(box[2]-box[0],box[3]-box[1]),method=Image.Resampling.LANCZOS)
  x=box[0]+(box[2]-box[0]-fit.width)//2;y=box[1]+(box[3]-box[1]-fit.height)//2
  canvas.paste(fit,(x,y))
  # No color filter, tint, rounded mask, painted labels or glow on UI pixels.
  assert canvas.crop((x,y,x+fit.width,y+fit.height)).tobytes()==fit.tobytes()
  placements.append({**record,'destination':[x,y,x+fit.width,y+fit.height],'resizedPixelSha256':sha(fit.tobytes()),'processing':'Aspect-preserving Lanczos resize only; no redrawing, color grading or UI painting'})
 panel((62,280,1586,1367))
 panel((1622,280,2500,785))
 panel((1622,812,2500,1454))
 worldPath='docs/media/rc5/gallery/A-world-experience-preview.png'
 world=source(worldPath,'Unmodified approved full RC.5 Herdr window; World, terminal, Spaces/status and Pomodoro; sanitized synthetic local workspace')
 paste_native(world,(81,300,1567,1348),{'kind':'full-native-world-window','source':worldPath,'sourceCrop':[0,0,world.width,world.height]})
 label('8 COMPANIONS',(2061,295),34,center=True)
 cardsPath='docs/media/rc5/gallery/B-rpg-companions-preview.png'
 cards=source(cardsPath,'Unmodified approved full Cards native screenshot; source of eight actual Cards')
 crops=[]
 for row,count in [(0,3),(1,3),(2,2)]:
  for col in range(count):crops.append((25+col*261,289+row*252,274+col*261,529+row*252))
 for i,cid in enumerate(IDS):
  x=1643+(i%4)*210;y=349+(i//4)*208
  paste_native(cards.crop(crops[i]),(x,y,x+202,y+195),{'kind':'native-character-card','characterId':cid,'characterName':families[cid]['characterName'],'source':cardsPath,'sourceCrop':crops[i],'gridRow':i//4,'gridColumn':i%4})
 label('16 THEME VARIANTS',(2061,825),32,center=True)
 # 4x4: two Dark rows, then two Light rows. Identical family order in each
 # appearance group, so corresponding Dark/Light captures align by column.
 label('DARK',(1660,872),19,fill=(218,190,255,255))
 label('LIGHT',(1669,1161),19,fill=(255,216,240,255))
 for appearance,startY,rowOffset in [('dark',903,0),('light',1188,2)]:
  for i,cid in enumerate(IDS):
   tid=families[cid]['variants'][appearance];theme=themes[tid]
   path=f'docs/media/rc5/themes/{cid}-{appearance}.webp';im=source(path,'Approved actual native '+theme['displayName']+' capture; matched window/zoom/DPI')
   x=1669+(i%4)*202;y=startY+(i//4)*129
   paste_native(im,(x,y,x+178,y+125),{'kind':'native-theme-capture','source':path,'themeId':tid,'themeName':theme['displayName'],'appearance':appearance,'gridRow':rowOffset+i//4,'gridColumn':i%4,'sourceCrop':[0,0,im.width,im.height]})
 # Minimal footer; no additional Two View Modes section. Reference branding,
 # tagline, blossoms, moon, architecture and reflected neon remain decorative.
 label('AUTHENTIC RC.5 CAPTURES',(W//2,1495),27,fill=(255,216,249,255),center=True)
 # Capture pixels are verified after all later decoration, ensuring no glow
 # or text accidentally spills over any application image.
 for p in placements:
  assert sha(canvas.crop(tuple(p['destination'])).tobytes())==p['resizedPixelSha256'],p
 assert len([p for p in placements if p['kind']=='native-character-card'])==8
 assert len([p for p in placements if p['kind']=='native-theme-capture'])==16
 master=canvas.convert('RGB');save(master,out/'poster-master.png')
 preview=master.resize((1600,1000),Image.Resampling.LANCZOS);save(preview,out/'gallery-preview-candidate.png')
 thumbnail=preview.resize((450,281),Image.Resampling.LANCZOS);save(thumbnail,out/'thumbnail.png')
 oldPath='preview.png';old=source(oldPath,'Existing official Gallery preview, untouched; thumbnail comparison only')
 oldthumb=ImageOps.pad(old.convert('RGB'),(450,281),method=Image.Resampling.LANCZOS,color=(13,8,29))
 # Both thumbnails get the exact same 450x281 display slot. Old full-window
 # screenshot is contained, not cropped, so comparison does not hide its content.
 comparison=Image.new('RGB',(940,331),(13,8,29));cd=ImageDraw.Draw(comparison)
 cd.text((10,9),'EXISTING PREVIEW',font=font(18),fill=(255,227,250))
 cd.text((480,9),'NEW POSTER CANDIDATE',font=font(18),fill=(255,227,250))
 comparison.paste(oldthumb,(10,42));comparison.paste(thumbnail,(480,42));save(comparison,out/'thumbnail-comparison.png')
 manifest={'task':'23M.4','classification':'Promotional composition using approved native RC.5 captures. Not an unmodified application screenshot. No generative model invoked.','runtimeReleaseCommit':'da378aeceac07a8ff7537a89dfa9b532bfcdd19a','runtimeImplementation':'bdcfabb0d8f6ddcfbd9af561d7ced675d0285769','sourceMarketingCheckpoint':'97b6158fa9d8db7d1a46a6329568153ad207036e','referenceUsage':{'decorativeBackplateResize':[W,H],'opaqueReplacementMasks':MASKS,'decorativeWaterCrop':waterCrop,'generatedApplicationPixelsUsed':False,'note':'Owner-provided reference used for decorative branding/backdrop only. All original generated application visual regions are opaquely covered; their lettering, colors and UI are not used as native evidence.'},'toolchain':{'python':'3.x','pillow':PIL.__version__,'font':fontPath.name,'fontSha256':sha(fontPath.read_bytes())},'sources':list(sources.values()),'placements':placements,'characterCount':8,'themeCount':16,'themeGrid':'4 columns x 4 rows; rows 0/1 Dark, rows 2/3 Light','cardGrid':'4 columns x 2 rows','sourcePrivacy':'Approved M1 sanitized disposable native sessions; generic demo project only. No real account, quota, secret, private transcript or personal path. No settings/debug/update overlays.','nativeUiPixelsUnchangedByComposition':True,'rootPreviewUnchanged':sha((repo/'preview.png').read_bytes())==sources['preview.png']['sha256'],'outputs':[]}
 for name in ['poster-master.png','gallery-preview-candidate.png','thumbnail.png','thumbnail-comparison.png']:
  p=out/name;manifest['outputs'].append({'path':name,'dimensions':Image.open(p).size,'bytes':p.stat().st_size,'sha256':sha(p.read_bytes())})
 (out/'source-asset-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 return manifest

if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--repo',type=Path,default=Path.cwd());ap.add_argument('--reference',type=Path,required=True);ap.add_argument('--output',type=Path,default=Path(__file__).resolve().parent);a=ap.parse_args()
 m=build(a.repo.resolve(),a.reference.resolve(),a.output.resolve())
 print(json.dumps({'characters':m['characterCount'],'themes':m['themeCount'],'outputs':m['outputs'],'rootPreviewUnchanged':m['rootPreviewUnchanged']},indent=2))
