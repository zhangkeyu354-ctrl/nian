# 腾讯云手动上线草案测试记录

环境：隔离 Linux 执行器（Python 3.12.16），未连接腾讯云或 Render。GitHub 公开 API 两次只读核对在 Windows 完成。main 基线 acf85f7c。

## Python 离线测试（37项）

```
test_active_guard_both (test_deploy.RequestTests.test_active_guard_both) ... ok
test_bad_ci_status (test_deploy.RequestTests.test_bad_ci_status) ... ok
test_ci_changed_since_request (test_deploy.RequestTests.test_ci_changed_since_request) ... ok
test_expired_default (test_deploy.RequestTests.test_expired_default) ... ok
test_expired_force (test_deploy.RequestTests.test_expired_force) ... ok
test_force_string_rejected (test_deploy.RequestTests.test_force_string_rejected) ... ok
test_full_valid_request (test_deploy.RequestTests.test_full_valid_request) ... ok
test_pending_ci (test_deploy.RequestTests.test_pending_ci) ... ok
test_rate_limit_fail_closed (test_deploy.RequestTests.test_rate_limit_fail_closed) ... ok
test_stale_main (test_deploy.RequestTests.test_stale_main) ... ok
test_unapproved_event (test_deploy.RequestTests.test_unapproved_event) ... ok
test_unknown_health_even_force (test_deploy.RequestTests.test_unknown_health_even_force) ... ok
test_wrong_ci_sha (test_deploy.RequestTests.test_wrong_ci_sha) ... ok
test_wrong_tag_oid (test_deploy.RequestTests.test_wrong_tag_oid) ... ok
test_wrong_tag_target (test_deploy.RequestTests.test_wrong_tag_target) ... ok
test_already_current_does_not_restart (test_deploy.UpdaterTests.test_already_current_does_not_restart) ... Workflow YAML + shell syntax passed
Already deployed exact SHA; no restart
ok
test_build_failure_never_switches (test_deploy.UpdaterTests.test_build_failure_never_switches) ... ok
test_busy_during_build (test_deploy.UpdaterTests.test_busy_during_build) ... ok
test_busy_initial (test_deploy.UpdaterTests.test_busy_initial) ... ok
test_exact_success_and_previous (test_deploy.UpdaterTests.test_exact_success_and_previous) ... Deployed exact bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb; previous retained aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
Deployed exact bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb; previous retained aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
ok
test_explicit_force (test_deploy.UpdaterTests.test_explicit_force) ... ok
test_guard_expiry_or_superseded_before_switch (test_deploy.UpdaterTests.test_guard_expiry_or_superseded_before_switch) ... ok
test_main_change (test_deploy.UpdaterTests.test_main_change) ... ok
test_non_green_never_build (test_deploy.UpdaterTests.test_non_green_never_build) ... ok
test_restart_failure_rolls_back (test_deploy.UpdaterTests.test_restart_failure_rolls_back) ... Deployment failed: restoring previous release
ok
test_rollback_failure_preserves_both (test_deploy.UpdaterTests.test_rollback_failure_preserves_both) ... Deployment failed: restoring previous release
CRITICAL rollback could not be confirmed; preserve all release directories: restored process/version check failed
ok
test_unknown_health_force_blocks (test_deploy.UpdaterTests.test_unknown_health_force_blocks) ... ok
test_wrong_health_version_rolls_back (test_deploy.UpdaterTests.test_wrong_health_version_rolls_back) ... Deployment failed: restoring previous release
ok
test_wrong_sha (test_deploy.UpdaterTests.test_wrong_sha) ... ok
test_active_guard_before_approval (test_poll.PollTests.test_active_guard_before_approval) ... Waiting, no deployment: players connected: active=0, online=1
ok
test_consumed_request_never_queries_api (test_poll.PollTests.test_consumed_request_never_queries_api) ... ok
test_interrupted_request_never_restarted (test_poll.PollTests.test_interrupted_request_never_restarted) ... Interrupted deployment request retained as consumed; review site and dispatch again.
ok
test_invalid_state_fail_closed (test_poll.PollTests.test_invalid_state_fail_closed) ... ok
test_no_tag_never_queries_api (test_poll.PollTests.test_no_tag_never_queries_api) ... ok
test_passes_exact_oid_target_expiry_no_force (test_poll.PollTests.test_passes_exact_oid_target_expiry_no_force) ... Starting approved SHA bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb, force=False
ok
test_rate_limit_backoff (test_poll.PollTests.test_rate_limit_backoff) ... Waiting, no deployment: GitHub public API HTTP 403
ok
test_update_failure_consumes_request (test_poll.PollTests.test_update_failure_consumes_request) ... Starting approved SHA bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb, force=False
Updater failed, request consumed. Review journal/health before another dispatch.
ok

----------------------------------------------------------------------
Ran 37 tests in 0.013s

OK

```

## Linux 真实临时仓库与 workflow 本地模拟

```
Prepare exact f306747dc56a655c8c6ca05e5e274bdf4709dc3e beside current installation
warning: source repository is shallow, ignoring --local
warning: --local is ignored
REAL local Git shallow seed clone, fetch full SHA, detached verification, atomic symlink switch+rollback, candidate cleanup passed
MOCK GitHub actual bash+jq workflow normal PASS
MOCK GitHub actual bash+jq workflow force PASS
MOCK GitHub actual bash+jq workflow red PASS
MOCK GitHub actual bash+jq workflow stale PASS
MOCK GitHub actual bash+jq workflow wrongbranch PASS
Temporary offline-only fixtures removed

```

## GitHub 公开 REST 实际只读验证
- 精确 latest CI 查询：id=51985165984, run_attempt=1, head_sha=acf85f7c0dc02e620eb58cdd58cf15461f5e563b, head_branch=main, path=.github/workflows/ci.yml, event=push, status=completed, conclusion=success。
- compare d0bfc9b8bb0764cf8cff3c8201173138c6d4806f...acf85f7c0dc02e620eb58cdd58cf15461f5e563b 返回 status=ahead, merge_base=d0bfc9b8bb0764cf8cff3c8201173138c6d4806f, ahead_by=1。
- **未测**：真实 Actions 写 tag / 真实腾讯云服务和实际构建切换/实际回滚 / systemd 定时器启用；本分支为未启用草案，绝不写真实部署请求、不开公网入口或新密码。应先在备站或快照演练。实际轮询 GitHub API 配额不足时拒绝部署。


## 最终待提交文件复验
```
...............Already deployed exact SHA; no restart
....Deployed exact bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb; previous retained aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
Deployed exact bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb; previous retained aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
.....Deployment failed: restoring previous release
...Deployment failed: restoring previous release
CRITICAL rollback could not be confirmed; preserve all release directories: restored process/version check failed
Deployment failed: restoring previous release
..Waiting, no deployment: players connected: active=0, online=1
..Interrupted deployment request retained as consumed; review site and dispatch again.
...Starting approved SHA bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb, force=False
.Waiting, no deployment: GitHub public API HTTP 403
.Starting approved SHA bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb, force=False
Updater failed, request consumed. Review journal/health before another dispatch.
.
----------------------------------------------------------------------
Ran 37 tests in 0.011s

OK
FINAL EXACT SOURCES: workflow YAML + bash syntax and unit file parse OK

Prepare exact ab5ace199adebaabdfbc6fe04c7cbb3ccb2d7197 beside current installation
warning: source repository is shallow, ignoring --local
warning: --local is ignored
FINAL EXACT SOURCES: actual local shallow clone, full SHA fetch, safe env permission, atomic link switch+restore, candidate cleanup OK

```
