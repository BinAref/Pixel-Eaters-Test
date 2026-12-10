import unittest

from campaign_quality import minimum_gap, route_metrics


class CampaignQualityTests(unittest.TestCase):
    def test_connected_color_uses_any_entrance_and_turns_corners(self):
        grid = [
            1, 1, 2, 3,
            2, 1, 1, 3,
            2, 3, 1, 2,
            3, 3, 1, 2,
        ]
        self.assertEqual(route_metrics(grid, 4, 4), (1, 4, 4))

    def test_diagonal_contacts_do_not_open_a_route(self):
        grid = [1, 2, 3, 2, 3, 1, 3, 1, 2]
        self.assertEqual(route_metrics(grid, 3, 3), (3, 1, 2))

    def test_revisiting_a_color_counts_as_another_region(self):
        self.assertEqual(route_metrics([1, 2, 1, 2], 1, 4), (4, 1, 2))

    def test_close_whites_fail_but_light_and_dark_separate(self):
        self.assertLess(minimum_gap([(255, 255, 255), (247, 251, 251)]), .03)
        self.assertGreater(minimum_gap([(255, 255, 255), (12, 55, 70)]), .5)
