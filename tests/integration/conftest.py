import pytest

from tests.fakes import FakeDB, uid
from tests.fakes_reports import FakeReports


@pytest.fixture
def db(monkeypatch):
    fake = FakeDB()
    fake.install(monkeypatch)
    return fake


class Scene:
    """Two organizations; A has a manager and two technicians, B has a manager."""

    def __init__(self, db):
        self.org_a, self.org_b = uid(), uid()
        self.manager_a, self.tech_1, self.tech_2, self.manager_b = uid(), uid(), uid(), uid()
        self.outsider = uid()  # member of nothing
        db.add_member(self.org_a, self.manager_a, "manager")
        db.add_member(self.org_a, self.tech_1, "technician")
        db.add_member(self.org_a, self.tech_2, "technician")
        db.add_member(self.org_b, self.manager_b, "manager")

    def path(self, org, user, name="photo-001.jpg"):
        return f"{org}/{user}/{name}"


@pytest.fixture
def scene(db):
    return Scene(db)


@pytest.fixture
def login(make_token, bearer):
    """login(user_id) -> Authorization headers for that user."""
    return lambda user_id: bearer(make_token(sub=user_id))


@pytest.fixture
def rdb(db, monkeypatch):
    """Report functions + report storage on top of the inspection fake."""
    fake = FakeReports(db)
    fake.install(monkeypatch)
    return fake
