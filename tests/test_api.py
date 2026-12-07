import os
import subprocess
import time
import requests


def wait_for_server(url, proc, timeout=10.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if proc.poll() is not None:
            _, stderr = proc.communicate()
            raise RuntimeError(
                f"Node server exited early with code {proc.returncode}:\n{stderr.decode()}"
            )
        try:
            resp = requests.get(url, timeout=1.0)
            if resp.status_code == 200:
                return
        except requests.RequestException:
            time.sleep(0.2)
    raise TimeoutError(f"Server did not start within {timeout}s")


def test_backend_search_ranking_and_redirect():
    env = os.environ.copy()
    env["PORT"] = "3099"
    env["DATABASE_URL"] = ""
    env["REDIS_URL"] = ""
    env["ALI_APP_KEY"] = "your_app_key"
    env["DOMAIN_NAME"] = "http://localhost:3099"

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

        # 1. Проверка health
        health = requests.get(f"{base_url}/api/health", timeout=5).json()
        assert health["status"] == "ok"

        # 2. Проверка валидации пустого запроса
        bad_resp = requests.post(
            f"{base_url}/api/v1/search",
            headers={"X-Telegram-User-Id": "12345"},
            json={"query": "a"},
            timeout=5,
        )
        assert bad_resp.status_code == 400

        # 3. Проверка поиска и сортировки по цене
        search_resp = requests.post(
            f"{base_url}/api/v1/search",
            headers={"X-Telegram-User-Id": "12345"},
            json={"query": "наушники", "sortBy": "price_asc"},
            timeout=5,
        )
        assert search_resp.status_code == 200
        data = search_resp.json()
        items = data["items"]
        assert len(items) == 4
        prices = [item["priceRub"] for item in items]
        assert prices == sorted(prices)

        # 4. Проверка 302-редиректа по токену
        token = items[0]["redirectUrl"].split("/go/")[1]
        redir = requests.get(f"{base_url}/go/{token}", allow_redirects=False, timeout=5)
        assert redir.status_code == 302
        assert "aliexpress" in redir.headers["Location"]
    finally:
        proc.terminate()
        proc.wait(timeout=5)
