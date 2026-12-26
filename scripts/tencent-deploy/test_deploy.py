"""Offline unit/fault-injection tests, never connects to a live server or GitHub."""
import copy
import unittest
from datetime import datetime, timezone, timedelta

from deploy_common import (
    Blocked, Deferred, TAG, CI_PATH, REQUEST_PATH, check_run, latest_green,
    request_from_tag, validate_approval, require_idle,
)
from pinned_update import deploy

OLD, TARGET, WRONG, OID = ("a"*40, "b"*40, "c"*40, "d"*40)
NOW = datetime(2026, 12, 27, 3, 0, 0, tzinfo=timezone.utc)


def record(req=None):
    r = req or {
        "schema":1, "target":TARGET, "force":False, "requested_at":"2026-12-27T03:00:00Z",
        "ci_run_id":10,"ci_run_attempt":1,"request_run_id":20,"request_run_attempt":2,
    }
    import json
    return {"sha":OID,"tag":TAG,"object":{"type":"commit","sha":TARGET},
            "tagger":{"date":r["requested_at"]},"message":json.dumps(r)}


def run(rid=10, attempt=1, path=CI_PATH, event="push", target=TARGET, status="completed", conclusion="success"):
    return {"id":rid, "run_attempt":attempt, "head_sha":target, "head_branch":"main", "path":path,
            "event":event, "status":status, "conclusion":conclusion}


class RequestTests(unittest.TestCase):
    def test_full_valid_request(self):
        r=request_from_tag(record(),OID,TARGET,NOW)
        def api(path):
            if path == "/actions/runs/20":
                return run(rid=20,attempt=2,path=REQUEST_PATH,event="workflow_dispatch")
            return {"workflow_runs":[run()]}
        validate_approval(r,api)
        self.assertFalse(r["force"])
    def test_stale_main(self):
        with self.assertRaises(Blocked):
            request_from_tag(record(),OID,WRONG,NOW)
    def test_wrong_tag_target(self):
        t=record();t["object"]["sha"]=WRONG
        with self.assertRaises(Blocked): request_from_tag(t,OID,TARGET,NOW)
    def test_wrong_tag_oid(self):
        with self.assertRaises(Blocked): request_from_tag(record(),WRONG,TARGET,NOW)
    def test_expired_default(self):
        with self.assertRaises(Blocked):
            request_from_tag(record(),OID,TARGET,NOW+timedelta(hours=2,seconds=1))
    def test_expired_force(self):
        r=request_from_tag(record(),OID,TARGET,NOW);r["force"]=True
        with self.assertRaises(Blocked):
            request_from_tag(record(r),OID,TARGET,NOW+timedelta(minutes=10,seconds=1))
    def test_force_string_rejected(self):
        r=request_from_tag(record(),OID,TARGET,NOW);r["force"]="true"
        with self.assertRaises(Blocked): request_from_tag(record(r),OID,TARGET,NOW)
    def test_bad_ci_status(self):
        with self.assertRaises(Blocked):
            latest_green(TARGET,lambda _p:{"workflow_runs":[run(conclusion="failure")]})
    def test_pending_ci(self):
        with self.assertRaises(Deferred):
            latest_green(TARGET,lambda _p:{"workflow_runs":[run(status="in_progress",conclusion=None)]})
    def test_wrong_ci_sha(self):
        with self.assertRaises(Blocked):
            latest_green(TARGET,lambda _p:{"workflow_runs":[run(target=WRONG)]})
    def test_unapproved_event(self):
        with self.assertRaises(Blocked):
            check_run(run(rid=20,attempt=2,path=REQUEST_PATH,event="push"),rid=20,attempt=2,
                      target=TARGET,path=REQUEST_PATH,events=("workflow_dispatch",))
    def test_ci_changed_since_request(self):
        r=request_from_tag(record(),OID,TARGET,NOW)
        def api(path):
            return run(rid=20,attempt=2,path=REQUEST_PATH,event="workflow_dispatch") if path=="/actions/runs/20" else {"workflow_runs":[run(attempt=2)]}
        with self.assertRaises(Blocked): validate_approval(r,api)
    def test_rate_limit_fail_closed(self):
        r=request_from_tag(record(),OID,TARGET,NOW)
        def api(_p): raise Deferred("GitHub API HTTP 403")
        with self.assertRaises(Deferred): validate_approval(r,api)
    def test_active_guard_both(self):
        for key in ("active","online"):
            h={"ok":True,"active":0,"online":0};h[key]=1
            with self.assertRaises(Deferred): require_idle(h,False)
            require_idle(h,True)
    def test_unknown_health_even_force(self):
        for h in ({"ok":True,"active":0},{"ok":True,"active":False,"online":0},{"ok":False,"active":0,"online":0}):
            with self.assertRaises(Deferred): require_idle(h,True)


class Fake:
    def __init__(self):
        self.cur="old"; self.main=TARGET;self.nextsha=TARGET; self.green=True
        self.force_health={"ok":True,"active":0,"online":0}
        self.become_busy=False;self.build_failure=False;self.main_moves=False
        self.restart_failure=False;self.health_failure=False;self.rollback_failure=False
        self.operations=[];self.oldsha=OLD
    def current_path(self): return self.cur
    def current_sha(self,p): return self.oldsha if p=="old" else self.nextsha
    def verify_process(self,release,target,wait_seconds=65):
        self.operations.append(("verify",release,target))
        if release=="new" and self.health_failure:return False
        if release=="old" and self.rollback_failure and any(x==("switch","old","current") for x in self.operations):return False
        return True
    def main_tip(self):return self.main
    def release_health(self):return dict(self.force_health)
    def verify_green(self,target):
        if not self.green:raise Blocked("CI failed")
        self.operations.append(("ci",target))
    def verify_forward(self,old,target):
        self.operations.append(("forward",old,target))
    def new_release(self):self.operations.append(("allocate",));return "new"
    def build(self,old,new,target):
        self.operations.append(("build",target))
        if self.build_failure:raise RuntimeError("npm build failed")
        if self.become_busy:self.force_health["online"]=1
        if self.main_moves:self.main=WRONG
    def switch(self,release,link="current"):
        self.operations.append(("switch",release,link))
        if link=="current":self.cur=release
    def restart(self):
        self.operations.append(("restart",self.cur))
        if self.cur=="new" and self.restart_failure:raise RuntimeError("restart failed")
    def discard_candidate(self,new):
        assert self.cur!=new
        self.operations.append(("discard",new))


class UpdaterTests(unittest.TestCase):
    def test_exact_success_and_previous(self):
        f=Fake()
        self.assertEqual(deploy(f,TARGET),"deployed")
        self.assertEqual(f.cur,"new")
        self.assertIn(("build",TARGET),f.operations)
        self.assertIn(("switch","old","previous"),f.operations)
        self.assertNotIn(("discard","new"),f.operations)
    def test_wrong_sha(self):
        f=Fake();f.nextsha=WRONG
        with self.assertRaises(Blocked):deploy(f,TARGET)
        self.assertEqual(f.cur,"old")
        self.assertNotIn(("switch","new","current"),f.operations)
    def test_main_change(self):
        f=Fake();f.main_moves=True
        with self.assertRaises(Blocked):deploy(f,TARGET)
        self.assertEqual(f.cur,"old")
    def test_busy_initial(self):
        f=Fake();f.force_health["active"]=1
        with self.assertRaises(Deferred):deploy(f,TARGET)
        self.assertNotIn(("allocate",),f.operations)
    def test_busy_during_build(self):
        f=Fake();f.become_busy=True
        with self.assertRaises(Deferred):deploy(f,TARGET)
        self.assertEqual(f.cur,"old")
        self.assertNotIn(("switch","new","current"),f.operations)
    def test_explicit_force(self):
        f=Fake();f.become_busy=True
        self.assertEqual(deploy(f,TARGET,True),"deployed")
    def test_unknown_health_force_blocks(self):
        f=Fake();f.force_health={"ok":True,"active":1}
        with self.assertRaises(Deferred):deploy(f,TARGET,True)
        self.assertNotIn(("allocate",),f.operations)
    def test_build_failure_never_switches(self):
        f=Fake();f.build_failure=True
        with self.assertRaises(RuntimeError):deploy(f,TARGET)
        self.assertEqual(f.cur,"old")
        self.assertIn(("discard","new"),f.operations)
        self.assertNotIn(("restart","old"),f.operations)
    def test_restart_failure_rolls_back(self):
        f=Fake();f.restart_failure=True
        with self.assertRaises(RuntimeError):deploy(f,TARGET)
        self.assertEqual(f.cur,"old")
        self.assertIn(("restart","old"),f.operations)
        self.assertIn(("discard","new"),f.operations)
    def test_wrong_health_version_rolls_back(self):
        f=Fake();f.health_failure=True
        with self.assertRaises(RuntimeError):deploy(f,TARGET)
        self.assertEqual(f.cur,"old")
        self.assertIn(("restart","old"),f.operations)
    def test_rollback_failure_preserves_both(self):
        f=Fake();f.health_failure=True;f.rollback_failure=True
        with self.assertRaisesRegex(RuntimeError,"rollback could not be confirmed"):
            deploy(f,TARGET)
        self.assertNotIn(("discard","new"),f.operations)
    def test_already_current_does_not_restart(self):
        f=Fake();f.oldsha=TARGET
        self.assertEqual(deploy(f,TARGET),"already")
        self.assertNotIn(("allocate",),f.operations)
    def test_guard_expiry_or_superseded_before_switch(self):
        f=Fake();checks=[]
        def guard():
            checks.append(1)
            if len(checks)>1:raise Blocked("request expired")
        with self.assertRaises(Blocked):deploy(f,TARGET,True,guard)
        self.assertEqual(f.cur,"old")
        self.assertNotIn(("switch","new","current"),f.operations)
    def test_non_green_never_build(self):
        f=Fake();f.green=False
        with self.assertRaises(Blocked):deploy(f,TARGET)
        self.assertNotIn(("allocate",),f.operations)


if __name__=="__main__":
    unittest.main(verbosity=2)
