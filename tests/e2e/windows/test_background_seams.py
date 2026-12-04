import unittest
from PIL import Image,ImageDraw
from background_seams import detect_vertical_seams

class SeamAnalysisTests(unittest.TestCase):
 def backdrop(self):
  im=Image.new('RGB',(180,140),(15,40,108));d=ImageDraw.Draw(im)
  for y in range(10,130,8):d.line((0,y,179,y),fill=(19,45,117))
  return im
 def test_one_and_two_pixel_cracks(self):
  im=self.backdrop();d=ImageDraw.Draw(im);d.rectangle((45,20,45,115),fill=(7,22,59));d.rectangle((120,20,121,115),fill=(7,22,59))
  result=detect_vertical_seams(im,(0,0,180,140))
  self.assertEqual([(s['x'],s['width']) for s in result['seams']],[(45,1),(120,2)])
 def test_waves_stars_and_wide_fill_are_not_narrow_seams(self):
  im=self.backdrop();d=ImageDraw.Draw(im);d.rectangle((90,30,125,100),fill=(7,22,59));d.point((25,40),fill='white')
  self.assertEqual(detect_vertical_seams(im,(0,0,180,140))['seams'],[])
 def test_hud_and_foreground_masks(self):
  im=self.backdrop();d=ImageDraw.Draw(im);d.rectangle((45,20,46,115),fill=(7,22,59))
  self.assertTrue(detect_vertical_seams(im,(0,0,180,140))['seams'])
  self.assertEqual(detect_vertical_seams(im,(0,0,180,140),[(40,15,60,120)])['seams'],[])
 def test_fractional_scale_and_antialiased_crack(self):
  im=self.backdrop();d=ImageDraw.Draw(im);d.rectangle((80,20,80,115),fill=(9,25,67))
  self.assertTrue(detect_vertical_seams(im,(0,0,180,140),display_scale=1.5)['seams'])

if __name__=='__main__':unittest.main()
