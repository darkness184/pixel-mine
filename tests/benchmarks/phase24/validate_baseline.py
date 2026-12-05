"""Re-run frozen release gates without touching an installed personal profile."""
import hashlib,json,os,re,subprocess,sys,tempfile,zipfile
from pathlib import Path

R=Path(__file__).resolve().parents[3]
BASE='7491fe03a85f661696d1355b7e7429655bc9a4c5'
RUNTIME='da378aeceac07a8ff7537a89dfa9b532bfcdd19a'
SHA='83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871'
OUT=R/'scratch/phase24/validation'

def main():
 OUT.mkdir(parents=True,exist_ok=True);results={}
 def run(name,args,env=None):
  p=subprocess.run(list(map(str,args)),cwd=R,env=env,capture_output=True,encoding='utf-8',errors='replace')
  (OUT/(name+'.log')).write_text(p.stdout+p.stderr,encoding='utf-8')
  results[name]={'returncode':p.returncode};print(name,p.returncode,flush=True)
  if p.returncode:raise RuntimeError(name+' failed: see scratch log')
  return p.stdout
 for ref,paths in [(BASE,['mods','layouts','themes','docs/media','preview.png','README.md','RECIPE.md']), (RUNTIME,['mods','layouts','themes'])]:
  delta=run('unchanged-'+ref[:7],['git','diff','--name-only',ref,'--',*paths]);assert not delta.strip(),delta
 assert subprocess.check_output(['git','rev-parse','v0.1.0-rc.5^{}'],cwd=R,text=True).strip()==RUNTIME
 archive=R/'dist/pixel-mine-v0.1.0-rc.5.zip';assert hashlib.sha256(archive.read_bytes()).hexdigest().upper()==SHA
 with zipfile.ZipFile(archive) as z:
  pngs=[n for n in z.namelist() if n.endswith('.png')];assert len(pngs)==114
  for n in pngs:assert z.read(n)==(R/n).read_bytes(),n
  themes=[n for n in z.namelist() if n.startswith('themes/') and n.endswith('.json')];assert len(themes)==16
  for n in themes:assert z.read(n)==(R/n).read_bytes()
  results['frozenArchive']={'sha256':SHA,'files':len(z.namelist()),'bytes':archive.stat().st_size,'pngs':len(pngs),'themes':len(themes),'allSourcePngBytesMatch':True}
 js=sorted((R/'mods').rglob('*.js'));assert len(js)==55
 timer_sites=[str(p.relative_to(R)).replace('\\','/')+':'+str(i+1) for p in js for i,line in enumerate(p.read_text(encoding='utf-8').splitlines()) if re.search(r'cx\.timer\.every\(',line)]
 assert len(timer_sites)==5
 assert 'PUBLIC_RELEASE_BUILD = true' in (R/'mods/pixel-mine/provider-scope.js').read_text(encoding='utf-8')
 run('node-tests',['node','--test',*sorted((R/'tests').glob('*.test.mjs'))])
 run('detector-tests',[sys.executable,'-m','unittest','discover','-s','tests/e2e/windows','-p','test_background_seams.py','-v'])
 run('benchmark-tests',[sys.executable,'-m','unittest','discover','-s','tests/benchmarks/phase24','-p','test_metrics.py','-v'])
 run('fixture-check',['node','tests/benchmarks/phase24/controllers.mjs','--fixtures-only'])
 for i,p in enumerate(js):run('syntax-'+str(i+1),['node','--check',p])
 run('characters',[sys.executable,'scripts/validate-character.py','--all'])
 run('panorama',[sys.executable,'scripts/build-island-panorama.py','--verify'])
 package=OUT/'package'
 run('public-package',[sys.executable,'scripts/package-release.py','--profile','public','--output-dir',package,'--name','pixel-mine-v0.1.0-rc.5'])
 rebuilt=package/'pixel-mine-v0.1.0-rc.5.zip'
 with zipfile.ZipFile(archive) as original,zipfile.ZipFile(rebuilt) as current:
  assert original.namelist()==current.namelist()
  changed=[n for n in original.namelist() if original.read(n)!=current.read(n)]
  assert set(changed)=={'README.md','RECIPE.md'},changed
  for n in changed:assert current.read(n)==subprocess.check_output(['git','show',BASE+':'+n],cwd=R)
  results['currentMainPackage']={'sha256':hashlib.sha256(rebuilt.read_bytes()).hexdigest().upper(),'bytes':rebuilt.stat().st_size,'files':len(current.namelist()),'changesFromPublishedArchive':changed,'changedNoticesMatchStartingMain':True,'allRuntimeBytesEqualPublished':True}
 extract=OUT/'extracted'
 with zipfile.ZipFile(rebuilt) as z:z.extractall(extract)
 with tempfile.TemporaryDirectory(prefix='pm-e2e-24a-check-') as tmp:
  env=os.environ.copy();env.update(HERDR_APP_HOME=str(extract),HC_SOCKET=r'\\.\pipe\pm-e2e-24a-check-unused',XDG_CONFIG_HOME=tmp+'/config',XDG_DATA_HOME=tmp+'/data',XDG_STATE_HOME=tmp+'/state')
  for origin,root in [('source',R),('extracted',extract)]:
   for mod in ['pixel-mine','pixel-mine-spaces','pixel-mine-effects']:run(origin+'-'+mod,['herdr-app','check',root/'mods'/mod],env)
 results['invariants']={'productionJs':len(js),'periodicTimerSites':timer_sites,'tagUnchanged':True,'runtimeSourceUnchanged':True,'marketingUnchanged':True,'officialDeterministicDoubleBuild':True}
 (OUT/'validation.json').write_text(json.dumps(results,indent=2)+'\n',encoding='utf-8')
 print('Frozen release checks complete',flush=True)

if __name__=='__main__':main()
