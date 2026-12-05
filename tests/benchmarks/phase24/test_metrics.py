import unittest
import tempfile
from pathlib import Path
from metrics import cpu_percent, percentile, validate_isolation, classify_capture, reserve_output

class MetricsTests(unittest.TestCase):
 def test_existing_evidence_cannot_be_overwritten(self):
  with tempfile.TemporaryDirectory() as root:
   target=Path(root)/'run';reserve_output(target);marker=target/'old.json';marker.write_text('preserve')
   with self.assertRaises(FileExistsError):reserve_output(target)
   self.assertEqual(marker.read_text(),'preserve')
 def test_postlaunch_command_failure_closes_disposable_runtime(self):
  from native_baseline import NativeRun
  from types import SimpleNamespace
  from unittest.mock import Mock
  n=NativeRun.__new__(NativeRun);n.s=SimpleNamespace(launch=Mock());n.foreground=Mock();n.close=Mock();n.cli=Mock(side_effect=RuntimeError('zoom command failed'))
  with self.assertRaisesRegex(RuntimeError,'zoom command failed'):n.launch_runtime()
  n.s.launch.assert_called_once();n.close.assert_called_once()
 def test_render_fallback_is_not_a_healthy_world(self):
  from PIL import Image, ImageDraw
  im=Image.new('RGB',(1808,1039),(23,19,38));d=ImageDraw.Draw(im)
  d.rectangle((12,375,686,377),fill=(255,190,115))
  self.assertEqual(classify_capture(im,1.5,'world')['verdict'],'render-fallback')
  self.assertEqual(classify_capture(Image.new('RGB',(1808,1039),(23,19,38)),1.5,'world')['verdict'],'world-not-visually-confirmed')
  d.rectangle((25,455,665,800),fill=(20,60,140));d.rectangle((12,375,686,377),fill=(23,19,38))
  self.assertEqual(classify_capture(im,1.5,'world')['verdict'],'world-color-evidence; human-review-required')
 def test_cpu_units_and_machine_normalization(self):
  self.assertAlmostEqual(cpu_percent(2_000_000,2,8)['oneCorePercent'],10)
  self.assertAlmostEqual(cpu_percent(2_000_000,2,8)['machinePercent'],1.25)
 def test_invalid_cpu_interval_rejected(self):
  with self.assertRaises(ValueError):cpu_percent(1,0,8)
 def test_percentile_interpolation_and_empty(self):
  self.assertAlmostEqual(percentile([5,1,4,2,3],95),4.8)
  self.assertIsNone(percentile([],95))
 def test_profile_and_socket_must_match(self):
  p=Path('tmp/pm-e2e-24a-test-123/home').resolve()
  validate_isolation(p,r'\\.\pipe\pm-e2e-24a-test-123')
  for home,socket in [(Path.home()/'.config/herdr-app',r'\\.\pipe\personal'),(p,r'\\.\pipe\pm-e2e-24a-other-123')]:
   with self.assertRaises(ValueError):validate_isolation(home,socket)

if __name__=='__main__':unittest.main()
