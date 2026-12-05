import unittest,zipfile,tempfile
from pathlib import Path
from optimized_world import acceptance_reasons,verified_extract,sampling_exclusions,configuration_exclusions

class OptimizedEvidenceTests(unittest.TestCase):
 def snapshots(self):
  return {'active':True,'animationTime':10},{'active':True,'animationTime':20,'actors':32,'nativeAgents':32,'currentAgents':32,'visibleActors':32,'view':'world','times':{}}
 def test_startup_fallback_is_not_erased_by_healthy_final_capture(self):
  before,after=self.snapshots()
  self.assertIn('native-fallback',acceptance_reasons(before,after,32,[{'verdict':'render-fallback'},{'verdict':'world-color-evidence; human-review-required'}],[]))
 def test_interrupted_calls_are_rejected_even_without_banner(self):
  before,after=self.snapshots();after['times']={'Mine.render':{'entered':4,'returned':3}}
  self.assertIn('incomplete-profile-call',acceptance_reasons(before,after,32,[{'verdict':'world-color-evidence; human-review-required'}],[]))
 def test_zoom_does_not_allow_missing_canonical_actors(self):
  before,after=self.snapshots();after.update(actors=31,visibleActors=16)
  reasons=acceptance_reasons(before,after,32,[{'verdict':'world-color-evidence; human-review-required'}],[],1)
  self.assertIn('actor-count',reasons);self.assertNotIn('visible-actor-count',reasons)
 def test_extraction_refuses_traversal_and_existing_evidence(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp);archive=root/'bad.zip'
   with zipfile.ZipFile(archive,'w') as z:z.writestr('../outside.txt','no')
   with self.assertRaises(ValueError):verified_extract(archive,root/'fresh')
   self.assertFalse((root/'outside.txt').exists())
   with self.assertRaises(FileExistsError):verified_extract(archive,root/'fresh')
 def test_sampling_gap_cannot_masquerade_as_continuous_rendering(self):
  sample={'activeFraction':1,'rawSamples':[{'t':0},{'t':.25},{'t':800}]}
  self.assertIn('sampling-discontinuity',sampling_exclusions([sample]))
 def test_actual_camera_drift_cannot_pass_requested_configuration(self):
  before={'camera':{'zoom':.5},'labelMode':'minimal'};after={'camera':{'zoom':.65},'labelMode':'minimal'}
  self.assertIn('camera-configuration-drift',configuration_exclusions(before,after,.5,'minimal'))
if __name__=='__main__':unittest.main()
