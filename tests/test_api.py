import io
import uuid
from fastapi.testclient import TestClient
from backend.main import app
from backend.worker import execute

client = TestClient(app)


def create_project():
    response = client.post('/api/v1/projects', json={'name': f'Test {uuid.uuid4().hex[:8]}'})
    assert response.status_code == 201
    return response.json()['id']


def test_project_isolation_and_validation():
    first, second = create_project(), create_project()
    run = client.post(f'/api/v1/projects/{first}/runs', json={'kind': 'blade_simulation'}).json()
    assert client.get(f'/api/v1/projects/{second}/runs').json()['total'] == 0
    assert client.post(f'/api/v1/projects/{first}/runs', json={'kind': 'blade_simulation'}).json()['id'] == run['id']
    assert client.post(f'/api/v1/projects/{first}/runs', json={'kind': 'blade_simulation', 'config': {'blade': {'length': -1}}}).status_code == 422
    assert client.delete(f'/api/v1/projects/{first}?confirm=true').status_code == 409
    assert client.post(f'/api/v1/runs/{run["id"]}/cancel').json()['status'] == 'canceled'


def test_job_completion_fields_and_exports():
    p = create_project()
    run = client.post(f'/api/v1/projects/{p}/runs', json={'kind': 'blade_simulation'}).json()
    execute(run['id'])
    assert client.get(f'/api/v1/runs/{run["id"]}').json()['status'] == 'completed'
    field = client.get(f'/api/v1/runs/{run["id"]}/fields?frame=80').json()
    assert field['units'] == 'K' and len(field['values']) == 65
    for fmt in ('csv', 'json', 'pdf'):
        response = client.get(f'/api/v1/runs/{run["id"]}/export/{fmt}')
        assert response.status_code == 200 and len(response.content) > 100
    assert client.get(f'/api/v1/runs/{run["id"]}/fields?frame=999').status_code == 422


def test_invalid_upload():
    p = create_project()
    response = client.post(f'/api/v1/projects/{p}/datasets', files={'file': ('bad.txt', b'unsafe')})
    assert response.status_code == 415
    response = client.post(f'/api/v1/projects/{p}/datasets', files={'file': ('bad.npz', b'unsafe')})
    assert response.status_code == 422


def test_failed_inference_and_checkpoint_compatibility():
    p = create_project()
    bad = client.post(f'/api/v1/projects/{p}/runs', json={"kind": "blade_inference", "checkpoint_run_id": str(uuid.uuid4())}).json()
    execute(bad['id'])
    assert client.get(f'/api/v1/runs/{bad["id"]}').json()['status'] == 'failed'
    retried = client.post(f'/api/v1/runs/{bad["id"]}/retry').json()
    assert retried['status'] == 'queued' and retried['id'] != bad['id']


def test_training_checkpoint_inference_after_reload():
    p = create_project()
    config = {"pinn": {"epochs": 2, "collocation": 8}}
    trained = client.post(f'/api/v1/projects/{p}/runs', json={"kind": "blade_train", "config": config}).json()
    execute(trained['id'])
    assert client.get(f'/api/v1/runs/{trained["id"]}').json()['status'] == 'completed'
    inferred = client.post(f'/api/v1/projects/{p}/runs', json={"kind": "blade_inference", "config": config,
                                                                  "checkpoint_run_id": trained['id']}).json()
    execute(inferred['id'])
    result = client.get(f'/api/v1/runs/{inferred["id"]}').json()
    assert result['status'] == 'completed' and result['metrics']['samples'] == 2665
    incompatible = client.post(f'/api/v1/projects/{p}/runs', json={"kind": "blade_inference",
        "config": {"blade": {"hot_tip": 1200}, "pinn": {"epochs": 2}}, "checkpoint_run_id": trained['id']}).json()
    execute(incompatible['id'])
    assert client.get(f'/api/v1/runs/{incompatible["id"]}').json()['status'] == 'failed'


def test_material_and_versioned_config_crud():
    p = create_project()
    material = {'name': 'Assumed alloy', 'density': 8000, 'conductivity': 25, 'specific_heat': 440}
    response = client.post(f'/api/v1/projects/{p}/materials', json=material)
    assert response.status_code == 201
    identifier = response.json()['id']
    assert client.get(f'/api/v1/projects/{p}/materials').json()[0]['conductivity'] == 25
    material['conductivity'] = 30
    assert client.patch(f'/api/v1/materials/{identifier}', json=material).json()['conductivity'] == 30
    assert client.delete(f'/api/v1/materials/{identifier}').status_code == 204
    first = client.post(f'/api/v1/projects/{p}/configurations', json={}).json()
    second = client.post(f'/api/v1/projects/{p}/configurations', json={'blade': {'hot_tip': 1200}}).json()
    assert first['version'] == 1 and second['version'] == 2


def test_supervised_benchmark_binding_and_loss():
    p = create_project()
    assert client.post(f'/api/v1/projects/{p}/runs', json={'kind':'benchmark_train','config':{'pinn':{'data_weight':1}}}).status_code == 422
    dataset = client.post(f'/api/v1/projects/{p}/datasets/benchmark').json()
    run = client.post(f'/api/v1/projects/{p}/runs', json={'kind':'benchmark_train',
        'config':{'pinn':{'epochs':2,'collocation':8,'data_weight':1}},'dataset_id':dataset['id']}).json()
    execute(run['id'])
    result = client.get(f'/api/v1/runs/{run["id"]}').json()
    assert result['status'] == 'completed' and result['metrics']['data_version']
    events = client.get(f'/api/v1/runs/{run["id"]}/events').json()
    assert any('supervised' in event for event in events)


def test_preprocessed_training_evaluation():
    project = create_project()
    dataset = client.post(f"/api/v1/projects/{project}/datasets/benchmark").json()
    path = f"/api/v1/projects/{project}/runs"
    response = client.post(path, json={"kind": "benchmark_train", "dataset_id": dataset["id"],
        "config": {"pinn": {"epochs": 4, "collocation": 8, "data_weight": 1}}})
    assert response.status_code == 202
    rid = response.json()["id"]
    execute(rid)
    result = client.get(f"/api/v1/runs/{rid}").json()
    assert result["status"] == "completed", result
    m = result["metrics"]
    assert (m["training_samples"], m["validation_samples"], m["test_samples"]) == (40640,5120,5376)
    events = client.get(f"/api/v1/runs/{rid}/events").json()
    best = min((e for e in events if "validation_mse" in e), key=lambda e:e["validation_mse"])
    assert m["best_epoch"] == best["epoch"]
    assert abs(m["validation_mse"] - best["validation_mse"]) < 1e-6
    assert m["test_rmse"] >= 0 and m["test_r2"] is not None
    checkpoint = client.post(path, json={"kind":"benchmark_inference","checkpoint_run_id":rid}).json()
    execute(checkpoint["id"])
    replay = client.get("/api/v1/runs/" + checkpoint["id"]).json()
    assert replay["metrics"]["rmse"] == m["rmse"]
