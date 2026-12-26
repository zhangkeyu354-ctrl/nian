# 腾讯云手动上线方案（草案：默认未启用，不动现有 Render）

目标：继续用 GitHub Actions 的手动按钮审批上线，腾讯云服务器主动拉取；不需要任何新增长期密钥、公开部署接口、GitHub 自托管 runner 或收费服务。此方案**不是已安装或已上线**，需先审核和在非正式站验收。

## 1. 站长操作

1. 在 GitHub 仓库 Actions 查看 main 最新完整提交号的 `ci` 成功。最新提交正在测试、失败、没有 CI 或 rerun 尚未通过，部署按钮会拒绝。
2. Actions → **deploy-tencent-manual** → Run workflow → Branch 选 **main**。默认 force=false。
3. 点击 Run workflow。成功只代表**提交上线路径请求**，不是已上线。服务器定时器最多等下一次约 5 分钟检查，空闲才进入构建。遇到有连接或检查不足，暂不部署。普通请求两小时有效；强制请求十分钟有效（到切换时仍有效才会切换）。
4. 在腾讯云 TAT/SSH 看 `sudo journalctl -u zhuoyou-deploy-request.service -n 100 --no-pager`。最终核对 `sudo -u zhuoyou git -C /opt/zhuoyou/current rev-parse HEAD` 等于审批完整 SHA、`curl -fsS 'http://127.0.0.1:3000/api/health?lite=1'` 版本等于其前七位。GitHub 请求成功不代表腾讯云切换成功。
5. 等待过程中 main 有更新、CI rerun 失败、请求过期，旧请求不能部署；核实最新提交后重新点。有人在玩时如果站长明确接受短暂掉线才勾 force，站点 health 不可用时即使 force 也拒绝。

## 2. 设计边界

- Workflow 只有 workflow_dispatch，无 schedule、push、workflow_run 触发。仅访问 GitHub 本仓库 API，使用 GitHub 当次任务临时 GITHUB_TOKEN（contents:write, actions:read）；不接触 dotenv、腾讯云、SSH、Render Secrets。
- 专用公共 annotated tag `refs/tags/deploy/tencent-request` 指向批准的精确 commit；tag JSON 包含 schema、SHA、force、请求时间、CI run ID/attempt、approval run ID/attempt。每次即便同一 SHA 重试也产生全新 tag。仅该 tag 允许覆盖；workflow 不写 main，不触发旧部署流程。
- 服务器用 public git ls-remote 查询 main/tag，正常无新请求时不消耗 GitHub REST 限额。仅有新请求时用公开 API 验证 tag、自身 approval workflow_dispatch 成功、精确 main 的最新 CI 成功。5 分钟轮询一次，最多每次 3 个 REST 查询（空闲正常不查）；真实更新再做少量 CI 与 ancestry 查询。共享 IP 公开 API 一般 60/小时，403、429、异常 JSON、网络超时一律拒绝，不使用旧结果冒充通过，API 临时失败回退 10 分钟再检查。若运行环境限制公开 API，本方案默认不部署，使用人工审查/TAT。
- 公共 tag 没有 secret；只有拥有 GitHub 仓库写权限的账号能修改。信任边界是仓库写入者，不是密码签名：有写权限的恶意管理员可改 tag/工作流（可进一步设置专用 tag ruleset，限制手动写；需管理员额外配置，本次不做）。consumer 核对精确 workflow、run ID/attempt、main、CI 和目标 SHA，拒绝误分支/未通过测试/轻量 tag/旧请求/重复请求。对已消费、失败和中断请求持久留痕，不自动重试危险失败。
- consumer 未执行 --initialize 就拒绝启动；初始化忽略现成的旧请求，必须安装后重新手动点。systemd timer 文件仅是草案，安装命令不自动 enable；禁用 timer 后不会继续接收请求。没有公网监听或 webhook。
- 默认要求 **active=0 且 online=0**，比仅活跃人数更保守，避免打断等待、挂机或仍在房的玩家；构建前/原子切换前均检查。毫秒级的新连接竞态仍然存在；若要保证无断线需要业务停进房/排空机制，本草案不改游戏协议。force 仍必须 health 正常、main 和 CI 正确、请求未过期/未被替换。
- pinned updater 独立于旧 zhuoyou-update，共用 /run/lock/zhuoyou-update.lock；本地 clone 现有 release 作种子、按批准 SHA fetch、FETCH_HEAD 和 checkout HEAD 两次核对、低权限 npm ci --prefer-offline + build（构建也带 RENDER_GIT_COMMIT）。先旁路构建成功，再原子换 current symlink 并重启；校验 systemd MainPID 的实际 cwd 是目标 release，health ok 且 version 正确（现有接口只有七位，另以完整 checkout SHA 证实）。重启报错/健康失败/信号中断触发回滚，检查旧 release 的 cwd 与健康版本，无法确认时保留全部并报告。没有触及 /var/lib/zhuoyou 数据目录和 /etc/zhuoyou.env。当前及上一版明确保留；早期版本不自动清理，磁盘不足两 GiB 拒绝新部署，人工检查后再处理旧版本，切勿删 current、previous 或数据。旧更新脚本仍保留，但不要同时使用；共用锁避免并发。
- SIGKILL、主机掉电、磁盘故障或数据库不兼容无法由脚本保证回滚；仅应用源码/进程切换的失败处理，不等于完整数据恢复。数据 schema 有破坏性升级时必须另做快照与人工验收。控制台/系统日志和真实语音、浏览器验收仍需要新站独立测试。

## 3. 部署工具安装（仅管理员审核后执行，**现在不要执行**）

在服务器本机先取到并核对本次已审核的 `scripts/tencent-deploy/` 文件，不要执行未审查的远程脚本。建议先在快照/非正式站演练。以下命令仅安装 root-owned 工具与 unit，不切换网站，不启动轮询器：

```bash
# 先 cd 至已人工审核的 scripts/tencent-deploy 目录
sudo install -d -o root -g root -m 755 /usr/local/lib/zhuoyou-deploy
sudo install -o root -g root -m 644 deploy_common.py pinned_update.py poll_request.py /usr/local/lib/zhuoyou-deploy/
sudo install -o root -g root -m 644 zhuoyou-deploy-request.service zhuoyou-deploy-request.timer /etc/systemd/system/
sudo install -d -o root -g root -m 700 /var/lib/zhuoyou-deploy
sudo python3 /usr/local/lib/zhuoyou-deploy/poll_request.py --initialize
sudo systemctl daemon-reload
sudo systemctl is-enabled zhuoyou-deploy-request.timer # 此时应为 disabled
```

另外确认公网只需原来网站 80/443；不申请新端口、权限和访问密钥。Python3、git、systemd 与 /opt/node24 都是现有 Ubuntu 安装依赖。上面初始化不会部署。若原有 timer 已存在，先审查并确认停用，切勿覆盖启用中的已有工具。

在明确批准轮询后才执行：

```bash
sudo systemctl enable --now zhuoyou-deploy-request.timer
sudo systemctl list-timers zhuoyou-deploy-request.timer
sudo journalctl -u zhuoyou-deploy-request.service -n 100 --no-pager
```

然后**重新**在 GitHub Actions 手动 dispatch。暂停接收新请求（不要强行停止可能正在切换/回滚的服务）：

```bash
sudo systemctl disable --now zhuoyou-deploy-request.timer
sudo systemctl status zhuoyou-deploy-request.service
```

## 4. 简单后备：腾讯云 TAT 手动更新，不启用 timer

如果本次需要最简单可靠的工作方式，就只安装、验收 pinned updater，不启用 poller。每次在 GitHub Actions 确认 main 最新成功 CI 完整 SHA，再在腾讯云 TAT 运行：

```bash
sudo /usr/bin/python3 /usr/local/lib/zhuoyou-deploy/pinned_update.py <准确的40位已通过CI的main SHA>
```

脚本仍验证 main/CI、当前版本、健康状态和空闲；force 必须管理员明确添加 --force 才能允许玩家暂时掉线。验证和回滚机制相同，无新增密钥。不建议使用只跟踪分支最新且不能严校 SHA 的旧命令，避免更新期间 main 变化造成未经批准版本上线。

## 5. 测试范围

`python3 -m unittest -v test_deploy.py test_poll.py` 只运行离线的故障注入与授权校验测试，不连接服务器、GitHub或 Render、不实际切换网站。真实 GitHub Actions 执行、公开 API 的实际响应、腾讯云真实 systemd/TAT 权限、git/npm 实际部署及回滚仍要在非正式站演练后再启用。旧 Render workflow 保持原样，不恢复自动发布。
