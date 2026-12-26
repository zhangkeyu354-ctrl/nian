import unittest
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import patch
from deploy_common import TAG_REF, MAIN_REF, Blocked, Deferred
import poll_request as p
import json
from test_deploy import TARGET, OID


def state(consumed=False):
    return {"initialized":True,"consumed":{OID:{"result":"success","at":1}} if consumed else {},
            "inflight":None,"backoff_until":0}


def fresh_tag():
    stamp=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    from deploy_common import TAG
    return {"sha":OID,"tag":TAG,"object":{"type":"commit","sha":TARGET},"tagger":{"date":stamp},
            "message":json.dumps({"schema":1,"target":TARGET,"force":False,"requested_at":stamp,
             "ci_run_id":10,"ci_run_attempt":1,"request_run_id":20,"request_run_attempt":1})}


class PollTests(unittest.TestCase):
    def test_consumed_request_never_queries_api(self):
        with patch.object(p,"load_state",return_value=state(True)),patch.object(p,"get_refs",return_value={MAIN_REF:TARGET,TAG_REF:OID}),patch.object(p,"public_api") as api,patch.object(p.subprocess,"run") as spawn:
            p.poll();api.assert_not_called();spawn.assert_not_called()
    def test_no_tag_never_queries_api(self):
        with patch.object(p,"load_state",return_value=state()),patch.object(p,"get_refs",return_value={MAIN_REF:TARGET}),patch.object(p,"public_api") as api:
            p.poll();api.assert_not_called()
    def test_invalid_state_fail_closed(self):
        with patch.object(p,"load_state",side_effect=Blocked("no init")),patch.object(p.subprocess,"run") as spawn:
            with self.assertRaises(Blocked):p.poll()
            spawn.assert_not_called()
    def test_interrupted_request_never_restarted(self):
        s=state();s["inflight"]=OID
        with patch.object(p,"load_state",return_value=s),patch.object(p,"consume") as consumed,patch.object(p,"get_refs") as refs,patch.object(p.subprocess,"run") as spawn:
            p.poll();consumed.assert_called_once_with(s,OID,"interrupted-manual-review-required");refs.assert_not_called();spawn.assert_not_called()
    def test_rate_limit_backoff(self):
        s=state()
        with patch.object(p,"load_state",return_value=s),patch.object(p,"get_refs",return_value={MAIN_REF:TARGET,TAG_REF:OID}),patch.object(p,"public_api",side_effect=Deferred("GitHub public API HTTP 403")),patch.object(p,"write_state") as write,patch.object(p.subprocess,"run") as spawn:
            p.poll();write.assert_called_once();self.assertGreater(s["backoff_until"],0);spawn.assert_not_called()
    def test_active_guard_before_approval(self):
        with patch.object(p,"load_state",return_value=state()),patch.object(p,"get_refs",return_value={MAIN_REF:TARGET,TAG_REF:OID}),patch.object(p,"public_api",return_value=fresh_tag()),patch.object(p.System,"release_health",return_value={"ok":True,"active":0,"online":1}),patch.object(p,"validate_approval") as approval,patch.object(p.subprocess,"run") as spawn:
            p.poll();approval.assert_not_called();spawn.assert_not_called()
    def test_passes_exact_oid_target_expiry_no_force(self):
        s=state()
        with patch.object(p,"load_state",return_value=s),patch.object(p,"get_refs",return_value={MAIN_REF:TARGET,TAG_REF:OID}),patch.object(p,"public_api",return_value=fresh_tag()),patch.object(p.System,"release_health",return_value={"ok":True,"active":0,"online":0}),patch.object(p,"validate_approval"),patch.object(p,"write_state"),patch.object(p,"consume") as consumed,patch.object(p.subprocess,"run",return_value=SimpleNamespace(returncode=0)) as spawn:
            p.poll()
            cmd=spawn.call_args.args[0]
            self.assertIn(TARGET,cmd);self.assertIn(OID,cmd);self.assertIn("--expires-at",cmd);self.assertNotIn("--force",cmd)
            consumed.assert_called_once_with(s,OID,"success")
    def test_update_failure_consumes_request(self):
        s=state()
        with patch.object(p,"load_state",return_value=s),patch.object(p,"get_refs",return_value={MAIN_REF:TARGET,TAG_REF:OID}),patch.object(p,"public_api",return_value=fresh_tag()),patch.object(p.System,"release_health",return_value={"ok":True,"active":0,"online":0}),patch.object(p,"validate_approval"),patch.object(p,"write_state"),patch.object(p,"consume") as consumed,patch.object(p.subprocess,"run",return_value=SimpleNamespace(returncode=1)):
            p.poll();consumed.assert_called_once_with(s,OID,"failed-manual-review-required")
