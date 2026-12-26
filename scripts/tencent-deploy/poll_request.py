#!/usr/bin/env python3
"""Queue consumer for explicitly approved GitHub deployment tags.
No inbound network endpoint, credentials, app-secret reads, or automatic main tracking.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import fcntl
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import time

from deploy_common import (
    MAIN_REF, TAG_REF, Blocked, Deferred, get_refs, parse_time, public_api,
    request_from_tag, sha, validate_approval, require_idle,
)
from pinned_update import System

STATE_DIR = Path("/var/lib/zhuoyou-deploy")
STATE = STATE_DIR / "state.json"
POLL_LOCK = STATE_DIR / "poll.lock"
UPDATER = Path("/usr/local/lib/zhuoyou-deploy/pinned_update.py")


def log(s):
    print(s, flush=True)


def write_state(data):
    fd, temp = tempfile.mkstemp(prefix=".state-", dir=STATE_DIR)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, sort_keys=True)
            f.flush()
            os.fsync(f.fileno())
        os.replace(temp, STATE)
        dfd = os.open(STATE_DIR, os.O_DIRECTORY)
        try:
            os.fsync(dfd)
        finally:
            os.close(dfd)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


def load_state():
    if not STATE.is_file() or STATE.is_symlink():
        raise Blocked("consumer not initialized; run --initialize once before enabling timer")
    state = json.loads(STATE.read_text(encoding="utf-8"))
    if (not isinstance(state, dict) or state.get("initialized") is not True or
        not isinstance(state.get("consumed"), dict) or
        type(state.get("backoff_until")) is not int):
        raise Blocked("invalid consumer state; never deploy until administrator reviews")
    if state.get("inflight") is not None:
        sha(state["inflight"])
    for key, value in state["consumed"].items():
        sha(key)
        if not isinstance(value, dict) or type(value.get("at")) is not int:
            raise Blocked("invalid consumed-request state")
    return state


def consume(state, oid, result):
    state["consumed"][sha(oid)] = {"result": result, "at": int(time.time())}
    state["inflight"] = None
    # Every approved request expires within two hours. Retain consumed identifiers for seven days.
    cutoff = time.time() - 7 * 86400
    state["consumed"] = {k:v for k,v in state["consumed"].items() if v["at"] >= cutoff}
    state["backoff_until"] = 0
    write_state(state)


def initialize():
    if STATE.exists() or STATE.is_symlink():
        raise Blocked("state already exists; refusing to erase previously consumed requests")
    refs = get_refs()
    state = {"initialized": True, "consumed": {}, "inflight": None, "backoff_until": 0}
    old = refs.get(TAG_REF)
    if old:
        state["consumed"][old] = {"result": "ignored-at-initialization", "at": int(time.time())}
    write_state(state)
    log("Initialized without deployment; all preexisting requests ignored. Dispatch a fresh request.")


def poll():
    state = load_state()
    if state.get("inflight"):
        # If the last polling service was interrupted mid-updater, never silently resume it.
        consume(state, state["inflight"], "interrupted-manual-review-required")
        log("Interrupted deployment request retained as consumed; review site and dispatch again.")
        return
    refs = get_refs()  # public git, does not spend unauthenticated REST quota
    oid = refs.get(TAG_REF)
    if oid is None or oid in state["consumed"]:
        return
    if time.time() < state["backoff_until"]:
        log("API/temporary failure backoff; no deployment")
        return
    try:
        tag = public_api(f"/git/tags/{sha(oid)}")
        req = request_from_tag(tag, oid, refs[MAIN_REF], datetime.now(timezone.utc))
        # Busy site: don't spend approval/CI API calls and don't build.
        require_idle(System().release_health(), req["force"])
        validate_approval(req)
        # Do not start a request superseded during validation.
        now = get_refs()
        if now.get(TAG_REF) != oid or now[MAIN_REF] != req["target"]:
            raise Blocked("request/main changed during validation")
    except Blocked as exc:
        consume(state, oid, "rejected")
        log(f"Request rejected; dispatch again: {exc}")
        return
    except Deferred as exc:
        # 5-minute timer and a 10-minute backoff on API failures remain below
        # GitHub's ordinary shared-IP 60/hour unauthenticated quota for this consumer.
        # Do not guess approval on 403/429/network failure.
        if "GitHub" in str(exc):
            state["backoff_until"] = int(time.time()) + 600
            write_state(state)
        log(f"Waiting, no deployment: {exc}")
        return

    # This is an immutable request, not following current main automatically.
    expiry = int(parse_time(req["requested_at"]).timestamp()) + (600 if req["force"] else 7200)
    if time.time() > expiry:
        consume(state, oid, "expired")
        return
    state["inflight"] = oid
    write_state(state)
    cmd = [sys.executable, str(UPDATER), req["target"], "--request-oid", oid,
           "--expires-at", str(expiry)]
    if req["force"]:
        cmd.append("--force")
    log(f"Starting approved SHA {req['target']}, force={req['force']}")
    # Updater has its own bounded network/build/restart operations and shared deployment lock.
    # Do not SIGKILL a switching updater by applying an enclosing subprocess timeout.
    rc = subprocess.run(cmd, check=False, stdin=subprocess.DEVNULL).returncode
    if rc == 0:
        consume(state, oid, "success")
    elif rc == 75:
        state["inflight"] = None
        state["backoff_until"] = int(time.time()) + 600
        write_state(state)
        log("Updater deferred (busy/offline/rate limit); no confirmed new release")
    else:
        consume(state, oid, "failed-manual-review-required")
        log("Updater failed, request consumed. Review journal/health before another dispatch.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--initialize", action="store_true")
    args = parser.parse_args()
    if os.geteuid() != 0:
        log("Must be root")
        return 1
    STATE_DIR.mkdir(mode=0o700, exist_ok=True)
    mode = STATE_DIR.lstat()
    if not stat.S_ISDIR(mode.st_mode) or mode.st_uid != 0 or mode.st_mode & 0o077:
        log("Unsafe state directory, stop")
        return 1
    fd = os.open(POLL_LOCK, os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "a", encoding="utf-8") as file:
        meta = os.fstat(file.fileno())
        if meta.st_uid or not stat.S_ISREG(meta.st_mode):
            log("Unsafe poll lock, stop")
            return 1
        try:
            fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return 0
        try:
            (initialize if args.initialize else poll)()
            return 0
        except Deferred as exc:
            log(f"Temporary failure, no deployment: {exc}")
            return 75
        except Exception as exc:
            log(f"Consumer stopped, no new request started: {exc}")
            return 1


if __name__ == "__main__":
    sys.exit(main())
