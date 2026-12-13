import tempfile
import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from install_pixel_mine import RC7_DIGEST, UPGRADE_ORDER, apply, recover


class InstallTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        root = Path(self.tmp.name)
        self.home = root / 'profile'
        self.journal = root / 'backup'
        self.home.mkdir()
        (self.home / 'shared.json').write_bytes(b'preferences')
        self.path = 'mods/pixel-mine/main.js'
        self.target = self.home / self.path

    def test_fresh_and_uninstall_preserve_preferences(self):
        apply(self.home, self.journal, {self.path: b'new'}, {})
        self.assertEqual(self.target.read_bytes(), b'new')
        recover(self.home, self.journal)
        self.assertFalse(self.target.exists())
        self.assertFalse(self.target.parent.exists())
        self.assertEqual((self.home / 'shared.json').read_bytes(), b'preferences')

    def test_fresh_directory_collision_stops_before_writes(self):
        self.target.parent.mkdir(parents=True)
        with self.assertRaisesRegex(ValueError, 'collision'):
            apply(self.home, self.journal, {self.path: b'new'}, {})
        self.assertFalse(self.journal.exists())

    def test_upgrade_and_drift_aware_recovery(self):
        self.target.parent.mkdir(parents=True)
        self.target.write_bytes(b'old')
        with self.assertRaisesRegex(ValueError, 'baseline'):
            apply(self.home, self.journal, {self.path: b'new'}, {self.path: b'different'})
        apply(self.home, self.journal, {self.path: b'new'}, {self.path: b'old'})
        self.target.write_bytes(b'user change')
        with self.assertRaisesRegex(ValueError, 'drift'):
            recover(self.home, self.journal)
        self.assertEqual(self.target.read_bytes(), b'user change')
        self.target.write_bytes(b'new')
        recover(self.home, self.journal)
        self.assertEqual(self.target.read_bytes(), b'old')

    def test_interruption_leaves_recoverable_inventory(self):
        second = 'mods/pixel-mine-spaces/main.js'
        def interrupt(path):
            if path == second:
                raise KeyboardInterrupt
        with self.assertRaises(KeyboardInterrupt):
            apply(self.home, self.journal, {self.path: b'new', second: b'other'}, {}, before_write=interrupt)
        self.assertEqual(self.target.read_bytes(), b'new')
        recover(self.home, self.journal)
        self.assertFalse(self.target.exists())

    def test_parent_file_collision_is_preflighted(self):
        (self.home / 'themes').write_bytes(b'user-owned')
        payload = {self.path: b'new', 'themes/pixel-mine.json': b'theme'}
        with self.assertRaisesRegex(ValueError, 'collision'):
            apply(self.home, self.journal, payload, {})
        self.assertFalse(self.target.exists())
        self.assertFalse(self.journal.exists())

    def test_late_collision_does_not_overwrite(self):
        def concurrent_edit(_):
            self.target.parent.mkdir(parents=True)
            self.target.write_bytes(b'user-owned')
        with self.assertRaisesRegex(ValueError, 'changed during install'):
            apply(self.home, self.journal, {self.path: b'new'}, {}, before_write=concurrent_edit)
        with self.assertRaisesRegex(ValueError, 'drift'):
            recover(self.home, self.journal)
        self.assertEqual(self.target.read_bytes(), b'user-owned')
    def test_corrupt_backup_blocks_all_recovery_writes(self):
        self.target.parent.mkdir(parents=True)
        self.target.write_bytes(b'old')
        apply(self.home, self.journal, {self.path: b'new'}, {self.path: b'old'})
        (self.journal / 'originals' / self.path).write_bytes(b'corrupt')
        with self.assertRaisesRegex(ValueError, 'Backup hash mismatch'):
            recover(self.home, self.journal)
        self.assertEqual(self.target.read_bytes(), b'new')

    def test_rc7_to_rc8_upgrade_order_and_rollback(self):
        self.assertEqual(len(RC7_DIGEST), 64)
        self.assertEqual(UPGRADE_ORDER[0], 'mods/pixel-mine/world-startup.js')
        self.assertEqual(UPGRADE_ORDER[-1], 'mods/pixel-mine/main.js')
        self.assertEqual(len(UPGRADE_ORDER), 7)
        (self.home / 'layouts').mkdir(parents=True)
        (self.home / 'layouts/pixel-mine.json').write_bytes(b'custom-layout')
        baseline = {}
        payload = {}
        for rel in UPGRADE_ORDER:
            payload[rel] = f'rc8:{rel}'.encode()
            if rel != 'mods/pixel-mine/world-startup.js':
                target = self.home / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                old_bytes = f'rc7:{rel}'.encode()
                target.write_bytes(old_bytes)
                baseline[rel] = old_bytes
        apply(self.home, self.journal, payload, baseline)
        for rel in UPGRADE_ORDER:
            self.assertEqual((self.home / rel).read_bytes(), payload[rel])
        self.assertEqual((self.home / 'layouts/pixel-mine.json').read_bytes(), b'custom-layout')
        self.assertEqual((self.home / 'shared.json').read_bytes(), b'preferences')
        recover(self.home, self.journal)
        self.assertFalse((self.home / 'mods/pixel-mine/world-startup.js').exists())
        for rel, old_bytes in baseline.items():
            self.assertEqual((self.home / rel).read_bytes(), old_bytes)
        self.assertEqual((self.home / 'layouts/pixel-mine.json').read_bytes(), b'custom-layout')
        self.assertEqual((self.home / 'shared.json').read_bytes(), b'preferences')
