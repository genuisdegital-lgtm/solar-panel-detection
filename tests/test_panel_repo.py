import unittest
from uuid import UUID
from unittest.mock import patch

from app.repositories import panel_repo


ORG_ID = UUID("440f92d7-087d-449b-9deb-80396b6a9e18")
PANEL_ID = UUID("11111111-2222-4333-8444-555555555555")


class _Query:
    def __init__(self, rows):
        self.rows = rows

    def select(self, *_args):
        return self

    def eq(self, *_args):
        return self

    def limit(self, *_args):
        return self

    def execute(self):
        return type("Result", (), {"data": self.rows})()


class _Database:
    def __init__(self, rows):
        self.rows = rows

    def table(self, _name):
        return _Query(self.rows)


class PanelReferenceTests(unittest.TestCase):
    def test_resolves_human_readable_panel_name(self):
        with patch.object(panel_repo, "get_supabase", return_value=_Database([{"id": str(PANEL_ID)}])):
            self.assertEqual(panel_repo.resolve_reference("A-14", ORG_ID), PANEL_ID)

    def test_rejects_unknown_or_ambiguous_panel_name(self):
        for rows in ([], [{"id": str(PANEL_ID)}, {"id": str(UUID(int=7))}]):
            with self.subTest(rows=rows):
                with patch.object(panel_repo, "get_supabase", return_value=_Database(rows)):
                    self.assertIsNone(panel_repo.resolve_reference("A-14", ORG_ID))

    def test_valid_uuid_must_belong_to_organization(self):
        with patch.object(panel_repo, "get_supabase", return_value=_Database([{"id": str(PANEL_ID)}])):
            self.assertEqual(panel_repo.resolve_reference(str(PANEL_ID), ORG_ID), PANEL_ID)
        with patch.object(panel_repo, "get_supabase", return_value=_Database([])):
            self.assertIsNone(panel_repo.resolve_reference(str(PANEL_ID), ORG_ID))


if __name__ == "__main__":
    unittest.main()
