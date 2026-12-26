#!/usr/bin/env python3
"""Pinned, rollback-safe update for an EXISTING zhuoyou installation, never an installer."""
from __future__ import annotations

import argparse
import contextlib
import fcntl
import json
import os
from pathlib import Path
import pwd
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import time
from urllib.request import build_opener, ProxyHandler, Request

from deploy_common import (
    GIT, MAIN_REF, TAG_REF, Blocked, Deferred, get_refs, latest_green, public_api,
    require_idle, sha,
)

APP = Path("/opt/zhuoyou")
DATA = "/var/lib/zhuoyou"
LOCK = "/run/lock/zhuoyou-update.lock"  # shared with the existing updater
HEALTH = "http://127.0.0.1:3000/api/health"
SERVICE = "zhuoyou"
PATH = "/opt/node24/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"


def say(text):
    print(text, flush=True)


class System:
    def __init__(self):
        self.app = APP
        self.current = APP / "current"

    def command(self, args, *, timeout=45, capture=False, **kwargs):
        proc = subprocess.run(
            [str(a) for a in args], check=True, timeout=timeout, text=True,
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE if capture else None,
            **kwargs,
        )
        return proc.stdout if capture else None

    def as_user(self, args, *, target="", timeout=60, capture=False, **kwargs):
        # No shell, no application secret env file sourced here, build unprivileged.
        env = ["PATH="+PATH, f"HOME={DATA}", "GIT_TERMINAL_PROMPT=0",
               "PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1"]
        if target:
            env.append("RENDER_GIT_COMMIT="+sha(target))
        cmd = ["runuser", "-u", "zhuoyou", "--", "env", *env, *args]
        # Isolate a build's subprocess tree. On timeout/interruption, stop that tree only
        # before discarding its scratch directory; never kill the live website process.
        proc = subprocess.Popen([str(x) for x in cmd], text=True, stdin=subprocess.DEVNULL,
                                stdout=subprocess.PIPE if capture else None, start_new_session=True, **kwargs)
        try:
            stdout, _ = proc.communicate(timeout=timeout)
        except BaseException:
            try:
                os.killpg(proc.pid, signal.SIGTERM)
                proc.communicate(timeout=10)
            except subprocess.TimeoutExpired:
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                proc.communicate()
            except ProcessLookupError:
                proc.communicate()
            raise
        if proc.returncode:
            raise subprocess.CalledProcessError(proc.returncode, proc.args, output=stdout)
        return stdout.strip() if capture else None

    def checked_release(self, p):
        p = Path(p)
        if p.parent != self.app or not p.name.startswith("release-") or p.is_symlink():
            raise Blocked("release path is not a real /opt/zhuoyou/release-* directory")
        if not p.is_dir() or p.resolve() != p:
            raise Blocked("release directory missing or outside APP")
        return p

    def current_path(self):
        if not self.current.is_symlink():
            raise Blocked("current is not the installed release symlink; stop")
        return self.checked_release(self.current.resolve(strict=True))

    def current_sha(self, old):
        return sha(self.as_user(["git", "-C", old, "rev-parse", "HEAD"], capture=True))

    def release_health(self, lite=False):
        try:
            # Local only: no environment proxy, no public deployment endpoint.
            u = HEALTH + ("?lite=1" if lite else "")
            with build_opener(ProxyHandler({})).open(Request(u), timeout=4) as res:
                data = json.loads(res.read(100_001))
                if res.status != 200 or not isinstance(data, dict):
                    raise ValueError("bad status or type")
                return data
        except (OSError, ValueError) as exc:
            raise Deferred("local site health unavailable or malformed") from exc

    def verify_process(self, release, target, *, wait_seconds=65):
        deadline = time.monotonic() + wait_seconds
        while True:
            try:
                pid = self.command(["systemctl", "show", SERVICE, "--property=MainPID", "--value"],
                                   capture=True, timeout=5).strip()
                if pid.isdecimal() and int(pid) > 0:
                    cwd = Path(f"/proc/{pid}/cwd").resolve(strict=True)
                    health = self.release_health(lite=True)
                    if cwd == release and health.get("ok") is True and health.get("version") == target[:7]:
                        return True
            except (OSError, subprocess.SubprocessError, Deferred):
                pass
            if time.monotonic() >= deadline:
                return False
            time.sleep(1)

    def restart(self):
        subprocess.run(["systemctl", "restart", SERVICE], check=True, timeout=45,
                       stdin=subprocess.DEVNULL)

    def switch(self, release, link="current"):
        # Use atomic replace on same filesystem; never follow an attacker-supplied .new symlink.
        release = self.checked_release(release)
        pending = self.app / f".{link}.next-{os.getpid()}-{time.time_ns()}"
        try:
            pending.symlink_to(release)
            os.replace(pending, self.app / link)
        finally:
            if pending.is_symlink():
                pending.unlink()

    def new_release(self):
        if shutil.disk_usage(self.app).free < 2 * 1024**3:
            raise Deferred("less than 2 GiB free disk; manual cleanup required")
        p = Path(tempfile.mkdtemp(prefix="release-pinned-", dir=self.app))
        account = pwd.getpwnam("zhuoyou")
        fd = os.open(p, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            os.fchown(fd, account.pw_uid, account.pw_gid)
            os.fchmod(fd, 0o755)
        finally:
            os.close(fd)
        return self.checked_release(p)

    def build(self, old, new, target):
        say(f"Prepare exact {target} beside current installation")
        self.as_user(["git", "clone", "--quiet", "--local", "--no-checkout", old, new], timeout=180)
        self.as_user(["git", "-C", new, "remote", "set-url", "origin", GIT], timeout=20)
        self.as_user(["git", "-C", new, "fetch", "--quiet", "--depth", "1", "origin", target], timeout=300)
        fetched = sha(self.as_user(["git", "-C", new, "rev-parse", "FETCH_HEAD"], capture=True))
        if fetched != target:
            raise Blocked("FETCH_HEAD does not equal approved SHA")
        self.as_user(["git", "-C", new, "checkout", "--quiet", "--detach", target], timeout=180)
        if self.current_sha(new) != target:
            raise Blocked("checked-out commit does not equal approved SHA")
        self.as_user(["npm", "ci", "--ignore-scripts", "--prefer-offline", "--no-audit", "--no-fund"],
                     target=target, cwd=new, timeout=1200)
        self.as_user(["npm", "run", "build"], target=target, cwd=new, timeout=1200)
        if self.current_sha(new) != target:
            raise Blocked("build did not retain exact commit")
        # Create a fresh private regular file exclusively (don't follow a preexisting symlink).
        f = new / ".release-env"
        fd = os.open(f, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o644)
        os.fchmod(fd, 0o644)
        with os.fdopen(fd, "w") as fp:
            fp.write(f"RENDER_GIT_COMMIT={target}\n")

    def discard_candidate(self, new):
        # Never delete existing release dirs or data. Only our own unsuccessful scratch release.
        new = self.checked_release(new)
        if self.current_path() == new:
            raise Blocked("refusing to remove active release")
        if not shutil.rmtree.avoids_symlink_attacks:
            raise Blocked("safe Linux directory deletion unavailable; preserve candidate")
        shutil.rmtree(new)

    def main_tip(self):
        return get_refs()[MAIN_REF]

    def verify_green(self, target):
        latest_green(target)

    def verify_forward(self, old_sha, target):
        # Existing Git repositories are shallow; do not guess ancestry from merge-base failure.
        # One public REST compare request, only on actual deploy, fail closed on rate limit.
        data = public_api(f"/compare/{old_sha}...{target}?per_page=1")
        if (data.get("status") != "ahead" or
            data.get("merge_base_commit", {}).get("sha") != old_sha):
            raise Blocked("target is not proven a descendant of current release; manual review")


def deploy(sysops, target, force=False, guard=lambda: None):
    """Pure orchestration boundary; no update proceeds until target/main/CI/health are proven."""
    target = sha(target)
    guard()
    old = sysops.current_path()
    old_sha = sysops.current_sha(old)
    if not sysops.verify_process(old, old_sha, wait_seconds=0):
        raise Deferred("installed release process/version cannot be verified")
    if sysops.main_tip() != target:
        raise Blocked("main changed; request another approved SHA")
    if old_sha == target:
        say("Already deployed exact SHA; no restart")
        return "already"
    require_idle(sysops.release_health(), force)
    sysops.verify_green(target)
    sysops.verify_forward(old_sha, target)
    new = None
    committed = False
    rollback_ok = False
    try:
        new = sysops.new_release()
        sysops.build(old, new, target)
        if sysops.current_sha(new) != target:
            raise Blocked("candidate SHA mismatch")
        if sysops.current_path() != old or sysops.main_tip() != target:
            raise Blocked("current/main changed while building; no switch")
        # Recheck exact latest CI and active sockets after the potentially long build.
        sysops.verify_green(target)
        guard()
        if sysops.main_tip() != target:
            raise Blocked("main changed immediately before switch")
        require_idle(sysops.release_health(), force)
        sysops.switch(new)
        sysops.restart()  # any failure here will roll back, including restart itself
        if not sysops.verify_process(new, target):
            raise RuntimeError("candidate process/health did not prove expected release and version")
        # Only record previous after the new version is proven. Never delete older releases automatically.
        sysops.switch(old, link="previous")
        committed = True
        say(f"Deployed exact {target}; previous retained {old_sha}")
        return "deployed"
    finally:
        if new is not None and not committed:
            # Compare actual symlink even if interrupted between switch() and restart().
            try:
                if sysops.current_path() != old:
                    say("Deployment failed: restoring previous release")
                    sysops.switch(old)
                    sysops.restart()
                    rollback_ok = sysops.verify_process(old, old_sha)
                    if not rollback_ok:
                        raise RuntimeError("restored process/version check failed")
                else:
                    rollback_ok = sysops.verify_process(old, old_sha, wait_seconds=0)
            except BaseException as exc:
                say(f"CRITICAL rollback could not be confirmed; preserve all release directories: {exc}")
                raise RuntimeError("rollback could not be confirmed") from exc
            if rollback_ok:
                try:
                    sysops.discard_candidate(new)
                except Exception as exc:
                    say(f"Candidate preserved for manual cleanup: {exc}")


@contextlib.contextmanager
def lock_update():
    fd = os.open(LOCK, os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "a", encoding="utf-8") as fp:
        meta = os.fstat(fp.fileno())
        if meta.st_uid != 0 or not stat.S_ISREG(meta.st_mode):
            raise Blocked("update lock must be a root-owned regular file")
        try:
            fcntl.flock(fp, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as exc:
            raise Deferred("another updater is running") from exc
        yield


def main():
    p = argparse.ArgumentParser()
    p.add_argument("sha", help="full approved main commit SHA (never a branch name)")
    p.add_argument("--force", action="store_true", help="explicitly allow disconnecting connected players")
    p.add_argument("--request-oid", help="optional exact approved request tag object")
    p.add_argument("--expires-at", type=int, help="optional request expiry UTC epoch")
    args = p.parse_args()
    if os.geteuid() != 0:
        say("Run as root; this is not a public service.")
        return 1
    # Turn TERM/INT into a normal exception so the deployment finally clause restores old.
    def interrupted(signum, _frame):
        raise InterruptedError(f"signal {signum}")
    signal.signal(signal.SIGTERM, interrupted)
    signal.signal(signal.SIGINT, interrupted)
    try:
        with lock_update():
            def guard():
                if args.request_oid is not None:
                    if get_refs().get(TAG_REF) != sha(args.request_oid):
                        raise Blocked("request superseded; no deployment")
                    if args.expires_at is None or time.time() > args.expires_at:
                        raise Blocked("approval expired; dispatch again")
                elif args.expires_at is not None:
                    raise Blocked("expiry without request tag is invalid")
            deploy(System(), args.sha, args.force, guard)
        return 0
    except Deferred as exc:
        say(f"Deferred (site unchanged or rollback verified): {exc}")
        return 75
    except Exception as exc:
        say(f"Deployment refused/failed: {exc}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
