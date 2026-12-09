"""Keep the checklist's two expressions in a single, ready-to-switch image."""

import re
import unittest
from xml.etree import ElementTree as ET

from build_check_faces import CHARACTERS, sprite


class CheckFaceTests(unittest.TestCase):
    def test_sprites_preserve_both_original_drawings(self):
        sources = sorted(CHARACTERS.glob('*-thinking.svg'))
        self.assertEqual(len(sources), 6)
        for source in sources:
            name = source.stem.removesuffix('-thinking')
            with self.subTest(character=name):
                actual = (CHARACTERS / f'{name}.svg').read_text(encoding='utf-8')
                self.assertEqual(actual, sprite(name), 'Regenerate with scripts/build_check_faces.py')
                root = ET.fromstring(actual)
                self.assertEqual(root.get('viewBox'), '0 0 96 48')
                self.assertEqual(len(root), 2)
                for index, state in enumerate(('thinking', 'happy')):
                    frame = root[index]
                    self.assertEqual(frame.get('x', '0'), str(index * 48))
                    self.assertEqual(frame.get('width'), '48')
                    self.assertEqual(frame.get('height'), '48')
                    original = ET.parse(CHARACTERS / f'{name}-{state}.svg').getroot()
                    def drawing(node):
                        return ET.canonicalize(ET.tostring(node, encoding='unicode'), strip_text=True)
                    self.assertEqual([drawing(child) for child in frame],
                                     [drawing(child) for child in original])

    def test_checking_changes_position_without_loading_another_image(self):
        css = (CHARACTERS.parents[1] / 'css/updates.css').read_text(encoding='utf-8')
        normal = re.search(r'\.check-face\s*\{([^}]+)\}', css)[1]
        checked = re.search(r'\.check-item input:checked ~ \.check-face\s*\{([^}]+)\}', css)[1]
        self.assertIn('left center / 200% 100%', normal)
        self.assertEqual(checked.strip(), 'background-position: right center;')
        for source in CHARACTERS.glob('*-thinking.svg'):
            name = source.stem.removesuffix('-thinking')
            self.assertIn(f'--face-image: url("../media/characters/{name}.svg")', css)

    def test_day_builder_checklist_shows_every_character(self):
        css = (CHARACTERS.parents[1] / 'day/day-builder.css').read_text(encoding='utf-8')
        normal = re.search(r'\.checks-card \.check-face\s*\{([^}]+)\}', css)[1]
        checked = re.search(r'\.reserve-row:is\(\.is-done, \.is-free\) \.check-face\s*\{([^}]+)\}', css)[1]
        self.assertIn('left center / 200% 100%', normal)
        self.assertEqual(checked.strip(), 'background-position: right center;')
        for source in CHARACTERS.glob('*-thinking.svg'):
            name = source.stem.removesuffix('-thinking')
            self.assertIn(f'--face-image: url("../media/characters/{name}.svg")', css)

    def test_progress_animation_cannot_invalidate_neighbouring_characters(self):
        css = (CHARACTERS.parents[1] / 'css/updates.css').read_text(encoding='utf-8')
        registration = re.search(r'@property --checks-progress\s*\{([^}]+)\}', css)[1]
        self.assertIn('inherits: false;', registration)
        card = re.search(r'\.updates\.checks\s*\{([^}]+)\}', css)[1]
        self.assertNotIn('transition:', card)
        transitions = re.findall(r'([^{}]+)\{[^{}]*transition:\s*--checks-progress[^{}]*\}', css)
        self.assertEqual([selector.strip() for selector in transitions], ['.checks-progress'])
        self.assertRegex(css, r'@media \(prefers-reduced-motion: no-preference\)\s*\{\s*\.checks-progress')


if __name__ == '__main__':
    unittest.main()
