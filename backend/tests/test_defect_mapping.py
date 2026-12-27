import unittest

from app.api.defect_mapping import map_detector_class


class DetectorClassMappingTests(unittest.TestCase):
    def test_registered_six_class_model_mapping(self):
        self.assertEqual(map_detector_class("bird_drop"), "bird")
        self.assertEqual(map_detector_class("clean"), None)
        self.assertEqual(map_detector_class("dust"), "dust")
        self.assertEqual(map_detector_class("cover"), "cover")
        self.assertEqual(map_detector_class("crack"), "crack")
        self.assertEqual(map_detector_class("normal"), None)

    def test_legacy_supported_classes_remain_compatible(self):
        for class_name in ("bird", "leaves", "surface"):
            with self.subTest(class_name=class_name):
                self.assertEqual(map_detector_class(class_name), class_name)

    def test_unknown_class_is_not_mislabeled_as_crack(self):
        self.assertIsNone(map_detector_class("electrical"))
        self.assertIsNone(map_detector_class("unexpected-class"))


if __name__ == "__main__":
    unittest.main()
