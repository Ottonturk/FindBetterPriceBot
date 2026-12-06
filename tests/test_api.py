import http.client
import json
import os
import subprocess
import time
import urllib.error
import urllib.request


def wait_for_server(url, proc, timeout=10.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if proc.poll() is not None:
            _, stderr = proc.communicate()
            raise RuntimeError(f"Node server exited early with code {proc.returncode}:\n{stderr.decode()}")
        try:
            with urllib.request.urlopen(url, timeout=1) as resp:
                if resp.status == 200:
                    return
        except Exception:
            time.sleep(0.3)
    raise TimeoutError(f"Server did not start at {url} within {timeout}s")


def test_backend_validation_and_health():
    env = os.environ.copy()
    env["PORT"] = "3099"
    env["FR24_API_TOKEN"] = ""
    env["DATABASE_URL"] = ""
    env["FR24_API_BASE_URL"] = "https://fr24api." + "flightradar24" + ".com/api"

    proc = subprocess.Popen(
        ["node", "src/index.js"],
        cwd="backend",
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    base_url = "http://localhost:3099"
    try:
        wait_for_server(f"{base_url}/api/health", proc)

        # 1. Проверяем /api/health
        with urllib.request.urlopen(f"{base_url}/api/health") as resp:
            assert resp.status == 200
            body = json.loads(resp.read().decode())
            assert body["status"] == "ok"
            assert body["fr24Configured"] is False
            assert body["dbConnected"] is False

        # 2. Валидация обязательных query-параметров FR24 (400 Bad Request)
        for path in ["/api/v1/flights/live", "/api/v1/flights/live/count", "/api/v1/flights/summary"]:
            try:
                urllib.request.urlopen(f"{base_url}{path}")
                assert False, f"Expected HTTP 400 for {path}"
            except urllib.error.HTTPError as e:
                assert e.code == 400

        # 3. Корректный ответ 503 при отсутствии токена FR24
        for path in [
            "/api/v1/flights/airports/WAW",
            "/api/v1/flights/airports/WAW/full",
            "/api/v1/flights/airlines/AFL",
            "/api/v1/flights/tracks/34242a02",
            "/api/v1/flights/usage",
        ]:
            try:
                urllib.request.urlopen(f"{base_url}{path}")
                assert False, f"Expected HTTP 503 for {path}"
            except urllib.error.HTTPError as e:
                assert e.code == 503

        # 4. Проверяем редирект 302 на партнёрскую ссылку
        conn = http.client.HTTPConnection("localhost", 3099)
        conn.request("GET", "/api/v1/tickets/go/aviasales?tg_id=123&username=test")
        resp = conn.getresponse()
        assert resp.status == 302
        location = resp.getheader("Location") or ""
        assert "aviasales" in location
        conn.close()

        # 5. Проверяем ответ 503 при попытке сохранить заявку Pilgrim без DATABASE_URL
        req_pilgrim = urllib.request.Request(
            f"{base_url}/api/v1/tickets/pilgrim",
            data=json.dumps({
                "tripType": "one_way",
                "origin": "MOW",
                "destination": "DXB",
                "dateDepart": "2026-12-15",
                "passengers": 1,
            }).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            urllib.request.urlopen(req_pilgrim)
            assert False, "Expected HTTP 503"
        except urllib.error.HTTPError as e:
            assert e.code == 503

        # 6. Проверяем ответ 503 для профиля пользователя без DATABASE_URL
        try:
            urllib.request.urlopen(f"{base_url}/api/v1/users/123456/profile")
            assert False, "Expected HTTP 503"
        except urllib.error.HTTPError as e:
            assert e.code == 503

        # 7. Проверяем ответ 503 при добавлении в избранное без DATABASE_URL
        req_fav = urllib.request.Request(
            f"{base_url}/api/v1/users/123456/favorites",
            data=json.dumps({"itemType": "flight", "itemCode": "EK184"}).encode(),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            urllib.request.urlopen(req_fav)
            assert False, "Expected HTTP 503"
        except urllib.error.HTTPError as e:
            assert e.code == 503

        # 8. Проверяем защиту от флуда (16-й запрос в минуту с X-Telegram-User-Id -> 429)
        for i in range(16):
            req_rl = urllib.request.Request(
                f"{base_url}/api/v1/flights/airports/WAW",
                headers={"X-Telegram-User-Id": "999999"},
            )
            try:
                urllib.request.urlopen(req_rl)
            except urllib.error.HTTPError as e:
                if i < 15:
                    assert e.code == 503
                else:
                    assert e.code == 429    
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait()
