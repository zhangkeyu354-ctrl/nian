# 备用入口试验手册（候选，未上线）

**这是同一个网站的第二条入口，不是第二套游戏服务器。** 香港主站继续持有账号库、房间、存档和语音信令。备用机仅做 HTTPS 反向代理，可选缓存少量经过校验的公开静态文件。主站后端不可用时，两条入口都不能玩。线路是否适合中国移动等运营商须在国内晚高峰实测，不能从日本测速推断。

## 玩家会看到什么

- 主站和备用入口可以进同一个房间，两边看到同一桌牌。已在玩的，请留在当前网址，网络恢复后先在**同一浏览器、同一网址**刷新：可用该入口已有的本地座位凭据重连。
- 换网址相当于换了浏览器存储。游客昵称、未合并的进度、座位凭据不会自动带过去；账号在新入口也需重新登录，登录后读的是同一份服务器个人资料、已验证历史和进度。即使同一账号，中途改用另一入口也**不保证接回原座位**。没有在链接、查询字符串、二维码或日志中增加任何座位 token、密码、session 或跨域传递。
- 两个可选备用域名的 Cookie 也互不共享。保留登录 Cookie 的 Secure、HttpOnly、SameSite=Lax、仅当前 host 等约束。邀请用玩家当前入口，仅分享公开房号；手动改用另一个入口可输入房号。画物语在公网用当前页面地址；其 LAN 发现接口在备用返回空列表，不泄漏主站内网地址。
- 如果原页面连 DNS / TLS 都打不开，页面自身无法跳转。先保留对外独立的入口页和可复制网址。本包的 Render 页面只是候选稿，没有发布。

## 信任链与上线前检查

1. 确认两台机器的时钟、TLS 主机名和证书链。主站应用只绑定 loopback，防火墙不能开放 app 端口。主站 Caddy 前不得再无意叠一层 CDN，备用 Caddy 看到的也必须是真实客户端 TCP 地址。**从主站入口日志核对备用请求的真实 TCP 来源**；商家显示的公网地址未必等于 NAT 出站地址。若出站地址共享、会漂移、无法控制或验证，停在诊断阶段；不能扩大到一段网、信任 XFF 或关 Origin 检查来凑上线。必要时另做可验证的专用回源通道，再重新验收。
2. 应用保留 `DBD_PUBLIC_URL` 原有 HTTPS 主域。试验才设置 `DBD_BACKUP_ORIGINS`（逗号分隔的精确 HTTPS Origin，不含路径、通配符、凭据或尾斜杠）和 `DBD_BACKUP_PROXY_IP`（上述独占出口的单个 IP）。不设置时原主站照常可用；错误配置只允许主站，不停应用，并输出警告。发布前应主动运行严格校验，错误必须停止发布：
   ```sh
   node --import tsx --input-type=module -e 'import {entryPolicy} from "./apps/server/src/entry-policy.ts"; let p=entryPolicy(process.env.DBD_PUBLIC_URL,process.env.DBD_BACKUP_ORIGINS,process.env.DBD_BACKUP_PROXY_IP); if(!p.enabled)process.exit(1)'
   ```
3. `primary.Caddyfile` （`PRIMARY_AUTHORITY` 指向规范主机名，`EDGE_EGRESS_IP` 为实测固定来源，`LOOPBACK_APP` 为现有 127.0.0.1 应用端口）只包含可纳入**现有**配置的回源头处理，不可拿片段覆盖主站配置。仅固定来源保留两种备用标识；其他请求删除标识。两条路都把 XFF 写成实际 TCP 来源。不要开启全网信任代理。应用只从本地 ingress 和精确的上一跳接收备用身份，并重验主站 Host、已列出的 HTTPS 别名和客户端 IP。普通账号 HTTP 写入仍强制同源 Origin；Socket/账号绑定也校验，旧内核同源轮询可用精确同源 Referer。无可靠来源的备用请求不能冒充登录用户。不同客户端的账号/反馈限流分开。应用不向客户端回显私有配置；备用的 `/api/info` 不返回 LAN 地址。
4. `edge.Caddyfile` 是可导入的两个片段。只为准确指定的两个备用 HTTPS 域名配置站点；保留现有诊断路径。使用 `import edge_routes` 代替原来的最终 503，**不是**在正式站执行。设置 `PRIMARY_AUTHORITY` 为主站真实 DNS 主机名（含非标准端口时须完全一致）。默认系统 CA 校验 TLS，不跳过验证、不改客户端 Origin、不共享 Cookie；上游的 HTTP/3 Alt-Svc 不透传。保持现有 h1/h2、不要顺带改 DNS、QUIC、防火墙或麦克风方案。
5. 可选缓存：运行 `node scripts/pilot-warm-immutable.mjs https://<主站> <本地暂存目录>`；只接受同一健康版本的公共带指纹 JS/CSS 的 raw/gzip/br 三套字节，校验解压 SHA，拒绝私有响应等。根据**成功**的 `manifest.json` 将 `PUBLIC_FINGERPRINT_DIR` 设为对应暂存子目录（内含 assets），将 `PUBLIC_FINGERPRINT_PATHS` 设为 manifest 里的精确相对网址，以空格分隔。不要用 `/assets/*`、目录浏览或任意 URL 缓存。无缓存时用一个存在的空目录及一个不存在的固定占位指纹路径。只对 GET/HEAD 且实际存在的清单文件本地响应；其余回源。更新失败继续旧配置，不能发布半套或删除仍被引用的静态文件。HTML、账号/API、语音、Socket.IO 都不缓存；不要记录请求 body、查询 token 或认证头。
6. 先离线复制当前配置与账号/房间备份，给线上配置跑 `caddy validate --config <候选完整文件> --adapter caddyfile`，以实际版本兼容为准。**本任务没有获准做任何正式站部署或重启**。获得独立授权与维护时段后，先确保主站单入口仍正常，确认主站识别精确来源，再开备用供私测；合成专用账号与仅测试人员的房间，不使用真实玩家账号。验收成功才考虑公开 Render 备用按钮。
7. 验收：国内移动、联通、电信，各两位，晚高峰原线路与备用对照；先确认证书与首屏，再测开房/邀请、出牌、同入口刷新/锁屏或切流量后回原座位、双向真机语音且至少一人用流量、两端登录后历史对应、普通反馈到达管理员侧。记录手机/内核/运营商、是否使用加速器、时间、失败发生在 DNS/TLS/加载/进房哪一步。不要传凭据或真实进度给测试者。

**回退顺序：** 隐藏未通过验收的备用公开按钮；备用恢复“诊断路由 + 游戏根 503”旧配置；保留全部主站数据，待已切入的测试房间退出后再移除主站的备用环境变量和回源分支，恢复原主站 Caddy 配置，验证主站开房、主站登录/反馈、语音和健康。不要删除账号表、存档、令牌或主站 Cookie。

## 自行复测（本机专用）

- Node 24、npm 依赖、Caddy 2.6.2、OpenSSL、Playwright Chromium/Edge。先 `npm ci`、`npm run build`、`npm run typecheck`。
- `npx vitest run apps/server/test/entry-policy.test.ts apps/server/test/accounts.test.ts`。
- `CADDY_BIN`、`OPENSSL_BIN`、`PW_CHROME` 可指定本机可执行文件；运行 `node scripts/verify-backup-entry.mjs`。脚本创建隔离临时目录、临时证书、随机本地端口，所有站点都绑 127.0.0.1。没有导入真实数据库、没有 GitHub 反馈转发凭据，不访问线上账号。浏览器用 .test 域名、临时 profile 与假麦克风，P2P 限本机、无真实 TURN。验收截图在 `output/backup-entry-test/`（不提交）。
- 本地测试中一个独立的 loopback TLS 端口模拟固定回源 TCP peer，这不等于已经验证真实出口 IP。开发人员可复测同入口刷新、跨入口同桌、登录隔离及账号进度；真实大陆路由、微信音频焦点、iOS 真机后台、TURN/NAT、长时/并发压力、真实 Render 发布及实际发往 GitHub 的反馈均不在本地结果范围。
