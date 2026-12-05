"""Release gates for the one-file label optimization; immutable prior evidence."""
import argparse,hashlib,json,os,re,subprocess,sys,tempfile,zipfile
from pathlib import Path
from metrics import reserve_output
R=Path(__file__).resolve().parents[3]
BASE='fdb7c02bc382c1eb6000d1c3971074780846bb11'
PUBLIC='7491fe03a85f661696d1355b7e7429655bc9a4c5'
RUNTIME='da378aeceac07a8ff7537a89dfa9b532bfcdd19a'
SHA='83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871'
ALLOWED={'mods/pixel-mine/world-ui-layout.js'}

def main():
 p=argparse.ArgumentParser();p.add_argument('--output',type=Path,required=True);a=p.parse_args();out=a.output.resolve();reserve_output(out);results={}
 def run(name,args,env=None):
  r=subprocess.run(list(map(str,args)),cwd=R,env=env,capture_output=True,encoding='utf-8',errors='replace')
  (out/(name+'.log')).write_text(r.stdout+r.stderr,encoding='utf-8',newline='\n');results[name]={'returncode':r.returncode}
  print(name,r.returncode,flush=True);assert r.returncode==0,name
  return r.stdout
 for ref in (PUBLIC,RUNTIME):
  changed=set(run('runtime-delta-'+ref[:7],['git','diff','--name-only',ref,'--','mods','themes','layouts']).splitlines());assert changed==ALLOWED,changed
 assert (R/'tests/reference/world-ui-layout-rc5.mjs').read_bytes()==subprocess.check_output(['git','show',BASE+':mods/pixel-mine/world-ui-layout.js'],cwd=R)
 assert not run('marketing-unchanged',['git','diff','--name-only',PUBLIC,'--','README.md','RECIPE.md','preview.png','docs/media']).strip()
 for evidence in ('docs/phase-24/evidence','docs/phase-24/evidence-24b1'):
  assert not run('preserved-'+Path(evidence).name,['git','diff','--name-only',BASE,'--',evidence]).strip()
  for path in (R/evidence).rglob('*'):
   if path.is_file():assert path.read_bytes()==subprocess.check_output(['git','show',BASE+':'+path.relative_to(R).as_posix()],cwd=R)
 assert subprocess.check_output(['git','rev-parse','v0.1.0-rc.5^{}'],cwd=R,text=True).strip()==RUNTIME
 original=R/'dist/pixel-mine-v0.1.0-rc.5.zip';assert hashlib.sha256(original.read_bytes()).hexdigest().upper()==SHA
 artwork=[]
 with zipfile.ZipFile(original) as z:
  pngs=[n for n in z.namelist() if n.endswith('.png')];assert len(pngs)==114
  for name in pngs:
   b=(R/name).read_bytes();assert b==z.read(name);artwork.append({'path':name,'sha256':hashlib.sha256(b).hexdigest().upper()})
  themes=[n for n in z.namelist() if n.startswith('themes/') and n.endswith('.json')];assert len(themes)==16
  for name in themes:assert (R/name).read_bytes()==z.read(name)
 (out/'artwork-digests.json').write_text(json.dumps(artwork,indent=2)+'\n',encoding='utf-8',newline='\n')
 js=sorted((R/'mods').rglob('*.js'));assert len(js)==55
 timers=[p.relative_to(R).as_posix()+':'+str(i+1) for p in js for i,line in enumerate(p.read_text(encoding='utf-8').splitlines()) if re.search(r'cx\.timer\.every\(',line)];assert len(timers)==5
 assert 'PUBLIC_RELEASE_BUILD = true' in (R/'mods/pixel-mine/provider-scope.js').read_text(encoding='utf-8')
 run('node-tests',['node','--test',*sorted((R/'tests').glob('*.test.mjs'))])
 run('detector-tests',[sys.executable,'-m','unittest','discover','-s','tests/e2e/windows','-p','test_background_seams.py','-v'])
 run('benchmark-tests',[sys.executable,'-m','unittest','discover','-s','tests/benchmarks/phase24','-p','test_*.py','-v'])
 run('fixture-check',['node','tests/benchmarks/phase24/controllers.mjs','--fixtures-only'])
 for i,path in enumerate(js):run('syntax-'+str(i+1),['node','--check',path])
 run('characters',[sys.executable,'scripts/validate-character.py','--all'])
 run('panorama',[sys.executable,'scripts/build-island-panorama.py','--verify'])
 package=out/'package';text=run('public-package',[sys.executable,'scripts/package-release.py','--profile','public','--output-dir',package,'--name','pixel-mine-v0.1.0-rc.5-24b2']);report=json.loads(text)
 archive=Path(report['archive']);extract=out/'extracted'
 with zipfile.ZipFile(original) as old,zipfile.ZipFile(archive) as new:
  assert old.namelist()==new.namelist()
  changed=[n for n in old.namelist() if old.read(n)!=new.read(n)];assert set(changed)==ALLOWED|{'README.md','RECIPE.md'},changed
  for name in ('README.md','RECIPE.md'):assert new.read(name)==subprocess.check_output(['git','show',PUBLIC+':'+name],cwd=R)
  entries={e['path']:e for e in json.loads(Path(report['manifest']).read_text(encoding='utf-8'))['entries']}
  for name in new.namelist():
   source=(R/name).read_bytes();entry=entries[name]
   if entry['crlfNormalized']:
    assert Path(name).suffix.lower() in {'.js','.json','.py','.md','.txt',''}
    assert b'\r\n' in source
    source=source.replace(b'\r\n',b'\n')
   assert new.read(name)==source,name
   assert hashlib.sha256(source).hexdigest().upper()==entry['sha256'],name
  new.extractall(extract)
  for name in new.namelist():assert (extract/name).read_bytes()==new.read(name),name
 with tempfile.TemporaryDirectory(prefix='pm-e2e-24b2-check-') as tmp:
  env=os.environ.copy();env.update(HERDR_APP_HOME=str(extract),HC_SOCKET=r'\\.\pipe\pm-e2e-24b2-check-unused',XDG_CONFIG_HOME=tmp+'/config',XDG_DATA_HOME=tmp+'/data',XDG_STATE_HOME=tmp+'/state')
  for origin,root in [('source',R),('extracted',extract)]:
   for mod in ['pixel-mine','pixel-mine-spaces','pixel-mine-effects']:run(origin+'-'+mod,['herdr-app','check',root/'mods'/mod],env)
 results['invariants']={'productionChanges':sorted(ALLOWED),'pngs':len(pngs),'themes':len(themes),'productionJs':len(js),'timerSites':timers,'approvedEvidenceAndMarketingUnchanged':True,'publishedArchiveAndTagUnchanged':True,'publicBuild':True,'personalRuntimeTouched':False}
 results['package']={**report,'changesFromPublishedArchive':changed}
 (out/'validation.json').write_text(json.dumps(results,indent=2)+'\n',encoding='utf-8',newline='\n')
 print('24B.2 validation complete',flush=True)
if __name__=='__main__':main()
