import unittest
from dense_world import eligibility, threshold_summary

class DenseWorldTests(unittest.TestCase):
 def test_blocked_attempt_does_not_supply_required_third_trial(self):
  rows=[{'count':24,'path':'transition','exclusions':['native-fallback']} for _ in range(2)]
  rows.append({'count':24,'path':'transition','blocked':True,'exclusions':['harness-transport-or-setup','native-fallback']})
  result=threshold_summary(rows)['transition']
  self.assertEqual(result['counts'][24]['trials'],2)
  self.assertIsNone(result['lowestReproducedInterruption'])
 def test_missing_visible_count_is_not_accepted(self):
  row={'currentAgents':16,'nativeAgents':16,'actors':16,'view':'world','active':True}
  self.assertIn('visible-actor-count',eligibility(row,16,{'verdict':'world-color-evidence; human-review-required'},[]))
 def test_aux_overlay_is_closed_before_next_action(self):
  from dense_world import DenseRun
  from types import SimpleNamespace
  from unittest.mock import patch
  n=DenseRun.__new__(DenseRun);n.s=SimpleNamespace(env={})
  with patch('native_baseline.NativeRun.action',return_value={'ok':True}),patch('dense_world.get_status',side_effect=[{'overlays':['mod-benchmark-24a']},{'overlays':[]}]) as status,patch('dense_world.time.sleep'):
   self.assertEqual(n.action(),{'ok':True});self.assertEqual(status.call_count,2)
 def test_diagnostics_cannot_establish_control_boundary(self):
  rows=[{'count':32,'path':'transition','diagnostic':True,'exclusions':[]} for _ in range(3)]
  self.assertIsNone(threshold_summary(rows).get('transition',{}).get('highestRepeatablyHealthy'))
 def test_controller_success_does_not_override_visual_failure(self):
  row={'currentAgents':32,'nativeAgents':32,'actors':32,'view':'world','active':True}
  self.assertIn('native-fallback',eligibility(row,32,{'verdict':'render-fallback'},[]))
 def test_wrong_mode_actor_count_and_host_errors_are_rejected(self):
  r={'currentAgents':8,'nativeAgents':32,'actors':7,'view':'cards','active':False}
  e=eligibility(r,32,{'verdict':'world-not-visually-confirmed'},['oops'])
  for reason in ['current-space-count','actor-count','controller-mode','host-inactive','native-errors','world-coverage']:self.assertIn(reason,e)
 def test_threshold_requires_three_trials_and_reports_mixed_boundary(self):
  rows=[{'count':n,'path':'transition','exclusions':([] if ok else ['native-fallback'])} for n,oks in [(16,[True]*3),(20,[True]),(24,[True,False,False]),(32,[False]*3)] for ok in oks]
  result=threshold_summary(rows)
  self.assertEqual(result['transition']['highestRepeatablyHealthy'],16)
  self.assertEqual(result['transition']['lowestRepeatablyInterrupted'],32)
  self.assertEqual(result['transition']['mixedCounts'],[24])

if __name__=='__main__':unittest.main()
