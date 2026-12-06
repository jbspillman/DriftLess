def test_placeholder_doc_crud(client):
    resp = client.post(
        "/api/placeholder-docs",
        json={
            "code": "admin_namespace_uuid",
            "name": "Admin Namespace UUID",
            "description": "The real SVM UUID ONTAP assigns when the admin SVM is created.",
            "how_to_find": "GET /api/svm/svms or `vserver show -fields uuid` on the cluster.",
        },
    )
    assert resp.status_code == 201
    created = resp.json()
    assert created["code"] == "admin_namespace_uuid"

    resp = client.get("/api/placeholder-docs")
    assert resp.status_code == 200
    assert len(resp.json()) == 1

    resp = client.put(f"/api/placeholder-docs/{created['id']}", json={"how_to_find": "Updated guidance."})
    assert resp.status_code == 200
    assert resp.json()["how_to_find"] == "Updated guidance."

    resp = client.delete(f"/api/placeholder-docs/{created['id']}")
    assert resp.status_code == 204
    assert client.get("/api/placeholder-docs").json() == []
