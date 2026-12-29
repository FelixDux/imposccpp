import io

import pytest
from PIL import Image


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    # The service creates its image and error directories in the working directory
    with pytest.MonkeyPatch.context() as patch:
        patch.chdir(tmp_path_factory.mktemp("service"))

        from imposc import app

        yield app.test_client()


IMPACTS_ARGS = {"omega": "2.8", "r": "0.8", "sigma": "0", "max_periods": "100",
                "phi": "0.5", "v": "0.5", "num_impacts": "100"}


def test_serves_front_end(client):
    response = client.get("/")

    assert response.status_code == 200
    assert response.mimetype == "text/html"
    assert b"static/plotter.js" in response.data


@pytest.mark.parametrize("name", ["plotter.js", "style.css"])
def test_serves_static_files(client, name):
    assert client.get(f"/static/{name}").status_code == 200


def test_lists_actions(client):
    response = client.get("/api")

    assert response.status_code == 200
    assert set(response.get_json()) == {"impacts", "singularity_set", "doa"}


def test_returns_plot(client):
    response = client.post("/api/impacts", json=IMPACTS_ARGS)

    assert response.status_code == 200
    assert response.mimetype == "image/png"
    assert response.data.startswith(b"\x89PNG")


@pytest.mark.parametrize("increments", [10, 50])
def test_doa_image_size_is_independent_of_increments(client, increments):
    response = client.post("/api/doa", json={
        "omega": "2.8", "r": "0.8", "sigma": "0", "max_periods": "100", "max_velocity": "4",
        "n_v_increments": increments, "n_phi_increments": increments, "n_iterations": "50"})

    assert response.status_code == 200
    assert Image.open(io.BytesIO(response.data)).size == (1000, 750)


def test_reports_invalid_argument(client):
    response = client.post("/api/impacts", json={**IMPACTS_ARGS, "omega": ""})

    assert response.status_code == 422
    assert response.get_json()["error"]


@pytest.mark.parametrize("name", ["nonsense", "info", "validate", "__init__"])
def test_rejects_unknown_actions(client, name):
    response = client.post(f"/api/{name}", json={})

    assert response.status_code == 404
    assert response.get_json()["error"]
