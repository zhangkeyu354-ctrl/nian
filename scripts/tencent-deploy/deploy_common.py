"""Shared, deliberately unauthenticated checks for the Tencent deployment tools."""
from __future__ import annotations

import json
import re
import subprocess
import urllib.error
import urllib.request
from datetime import datetime, timezone

REPO = "zhangkeyu354-ctrl/nian"
GIT = f"https://github.com/{REPO}.git"
API = f"https://api.github.com/repos/{REPO}"
TAG = "deploy/tencent-request"
MAIN_REF = "refs/heads/main"
TAG_REF = f"refs/tags/{TAG}"
CI_PATH = ".github/workflows/ci.yml"
REQUEST_PATH = ".github/workflows/deploy-tencent.yml"
SHA_RE = re.compile(r"^[0-9a-f]{40}$")
REQUEST_KEYS = {
    "schema", "target", "force", "requested_at",
    "ci_run_id", "ci_run_attempt", "request_run_id", "request_run_attempt",
}


class Blocked(RuntimeError):
    """A definitive reason not to deploy this request."""


class Deferred(RuntimeError):
    """Temporary failure, no deployment; a later explicit/queued check may retry."""


def sha(value: object) -> str:
    if not isinstance(value, str) or SHA_RE.fullmatch(value) is None:
        raise Blocked("not a full lower-case Git commit SHA")
    return value


def positive_int(v: object) -> int:
    if type(v) is not int or v <= 0:
        raise Blocked("invalid run id or attempt")
    return v


def parse_time(v: object) -> datetime:
    if not isinstance(v, str):
        raise Blocked("invalid request timestamp")
    try:
        return datetime.strptime(v, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    except ValueError as exc:
        raise Blocked("invalid UTC request timestamp") from exc


def get_refs() -> dict[str, str]:
    try:
        raw = subprocess.check_output(
            ["git", "-c", "credential.helper=", "ls-remote", "--refs", GIT, MAIN_REF, TAG_REF],
            text=True, timeout=25, stdin=subprocess.DEVNULL,
        )
    except (OSError, subprocess.SubprocessError) as exc:
        raise Deferred("public git ref query failed") from exc
    result = {}
    for line in raw.splitlines():
        parts = line.split()
        if len(parts) != 2 or parts[1] not in (MAIN_REF, TAG_REF) or parts[1] in result:
            raise Deferred("unexpected git ref response")
        result[parts[1]] = sha(parts[0])
    if MAIN_REF not in result:
        raise Deferred("main ref not returned")
    return result


def public_api(path: str) -> dict:
    """Never use credentials; rate limit/HTTP/network/JSON failure means no deployment."""
    if not path.startswith("/") or path.startswith("//"):
        raise Blocked("invalid GitHub API path")
    req = urllib.request.Request(API + path, headers={
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "zhuoyou-tencent-deploy/1",
    })
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            if response.status != 200:
                raise Deferred("GitHub API did not return HTTP 200")
            body = response.read(4_000_001)
            if len(body) > 4_000_000:
                raise Deferred("GitHub API response exceeded bound")
            result = json.loads(body)
            if not isinstance(result, dict):
                raise Deferred("unexpected GitHub JSON response")
            return result
    except urllib.error.HTTPError as exc:
        # In particular, public API rate limiting returns 403/429. Never infer success.
        raise Deferred(f"GitHub public API HTTP {exc.code}; retry only on later timer tick") from exc
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        raise Deferred("GitHub public API unavailable or malformed") from exc


def check_run(run: dict, *, rid: int, attempt: int, target: str, path: str, events: tuple[str, ...]) -> None:
    """Require the exact completed successful workflow, not merely a green branch."""
    expected = {
        "id": rid, "run_attempt": attempt, "head_sha": target,
        "head_branch": "main", "path": path,
    }
    if any(run.get(k) != v for k, v in expected.items()) or run.get("event") not in events:
        raise Blocked("workflow identity/commit/attempt mismatch")
    if run.get("status") != "completed":
        raise Deferred("workflow has not completed")
    if run.get("conclusion") != "success":
        raise Blocked("workflow did not succeed")


def latest_green(target: str, api=public_api) -> tuple[int, int]:
    """Check the newest CI run of the exact main commit; reject queued/failed reruns."""
    sha(target)
    data = api(f"/actions/workflows/ci.yml/runs?branch=main&head_sha={target}&per_page=1")
    runs = data.get("workflow_runs")
    if not isinstance(runs, list) or len(runs) != 1 or not isinstance(runs[0], dict):
        raise Deferred("no exact main CI run available")
    run = runs[0]
    rid, attempt = positive_int(run.get("id")), positive_int(run.get("run_attempt"))
    check_run(run, rid=rid, attempt=attempt, target=target, path=CI_PATH, events=("push", "workflow_dispatch"))
    return rid, attempt


def request_from_tag(tag: dict, oid: str, current_main: str, now: datetime) -> dict:
    """Parse exact annotated-tag metadata and reject stale/expired/wrong/ambiguous requests."""
    sha(oid)
    if tag.get("sha") != oid or tag.get("tag") != TAG or not isinstance(tag.get("object"), dict):
        raise Blocked("not the dedicated annotated deployment tag")
    try:
        req = json.loads(tag["message"])
    except (KeyError, TypeError, ValueError) as exc:
        raise Blocked("invalid deployment request JSON") from exc
    if not isinstance(req, dict) or set(req) != REQUEST_KEYS or type(req["schema"]) is not int or req["schema"] != 1:
        raise Blocked("unsupported request schema")
    target = sha(req["target"])
    if tag["object"].get("type") != "commit" or tag["object"].get("sha") != target:
        raise Blocked("tag does not point at requested commit")
    if target != current_main:
        raise Blocked("request is stale; main has changed, dispatch again")
    if type(req["force"]) is not bool:
        raise Blocked("force must be a real boolean")
    for key in ("ci_run_id", "ci_run_attempt", "request_run_id", "request_run_attempt"):
        positive_int(req[key])
    requested = parse_time(req["requested_at"])
    tagger = tag.get("tagger")
    if not isinstance(tagger, dict) or parse_time(tagger.get("date")) != requested:
        raise Blocked("tag timestamp differs from request")
    age = (now - requested).total_seconds()
    # A force request must never turn into an unattended disruptive deployment hours later.
    if age < -60 or age > (600 if req["force"] else 7200):
        raise Blocked("deployment request expired or has an invalid future timestamp")
    return req


def validate_approval(req: dict, api=public_api) -> None:
    run = api(f"/actions/runs/{req['request_run_id']}")
    check_run(
        run, rid=req["request_run_id"], attempt=req["request_run_attempt"],
        target=req["target"], path=REQUEST_PATH, events=("workflow_dispatch",),
    )
    # Also check the newest run now: do not use a prior green CI run after a failed rerun.
    current_ci = latest_green(req["target"], api)
    if current_ci != (req["ci_run_id"], req["ci_run_attempt"]):
        raise Blocked("CI run changed since approval; dispatch again")


def active_state(health: dict) -> tuple[int, int]:
    if health.get("ok") is not True:
        raise Deferred("site health not ok")
    active, online = health.get("active"), health.get("online")
    if type(active) is not int or type(online) is not int or min(active, online) < 0:
        raise Deferred("active/online is missing or invalid")
    return active, online


def require_idle(health: dict, force: bool) -> None:
    active, online = active_state(health)
    if not force and (active != 0 or online != 0):
        raise Deferred(f"players connected: active={active}, online={online}")
