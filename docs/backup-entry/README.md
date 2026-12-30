# 备用入口试验手册（候选，未上线）

**这是同一个网站的第二条入口，不是第二套游戏服务器。** 香港主站继续持有账号库、房间、存档和语音信令。备用机仅做 HTTPS 反向代理，可选缓存少量经过校验的公开静态文件。主站后端不可用时，两条入口都不能玩。线路是否适合中国移动等运营商须在国内晚高峰实测，不能从日本测速推断。

## 玩家会看到什么

- 主站和备用入口可以进同一个房间，两边看到同一桌牌。已在玩的，请留在当前网址，网络恢复后先在**同一浏览器、同一网址**刷新：可用该入口已有的本地座位凭据重连。
- 换网址相当于换了浏览器存储。游客昵称、未合并的进度、座位凭据不会自动带过去；账号在新入口也需重新登录，登录后读的是同一份服务器个人资料、已验证历史和进度。即使同一账号，中途改用另一入口也**不保证接回原座位**。没有在链接、查询字符串、二维码或日志中增加任何座位 token、密码、session 或跨域传递。
- 两个可选备用域名的 Cookie 也互不共享。保留登录 Cookie 的 Secure、HttpOnly、SameSite=Lax、仅当前 host 等约束。邀请用玩家当前入口，仅分享公开房号；手动改用另一个入口可输入房号。画物语在公网用当前页面地址；其 LAN 发现接口在备用返回空列表，不泄漏主站内网地址。
- 如果原页面连 DNS / TLS 都打不开，页面自身无法跳转。先保留对外独立的入口页和可复制网址。本包的 Render 页面只是候选稿，没有发布。

## 信任链与上线前检查

1. 确认两台机器的时钟、TLS 主机名和证书链。主站应用只绑定 loopback，防火墙不能开放 app 端口。主站保持当前 HTTPS，备用 Caddy 看到的必须是真实客户端 TCP 地址。没有确认备用机出站 NAT 独占（也没有可用的主站访问日志核对）；因此**不依据备机 IP、网段、XFF 或 Origin 信任备机**。改用专用机器间 mTLS：主站原 443 上另设一个私有 SNI，玩家仍只访问现有两个公网入口、无需客户端证书。双向证书都明确校验，证书私钥只保留在各自产生它的机器。
2. 应用保留 `DBD_PUBLIC_URL` 原有 HTTPS 主域。试验才设置 `DBD_BACKUP_ORIGINS`（逗号分隔的精确 HTTPS Origin，不含路径、通配符、凭据或尾斜杠）和 `DBD_BACKUP_TRUST_VERIFIED_INGRESS=1`。只有下文主站 mTLS 入站及公开入口剥除标头均配置、通过负例检查后才允许开启。无配置或错误配置仅允许主站，并输出警告，不停应用。先运行严格校验，错误必须停止发布：
   ```sh
   node --import tsx --input-type=module -e 'import {entryPolicy} from "./apps/server/src/entry-policy.ts"; let p=entryPolicy(process.env.DBD_PUBLIC_URL,process.env.DBD_BACKUP_ORIGINS,process.env.DBD_BACKUP_TRUST_VERIFIED_INGRESS); if(!p.enabled)process.exit(1)'
   ```
3. `primary.Caddyfile` 是已有主站代理的标头片段和专用 relay 代理片段，不可拿片段覆盖现有配置。公开入口无条件删除三种信任标头，包括 `X-ZL-Verified-Entry`。mTLS relay 独立站点只在真实 TLS SNI、唯一已验证客户端证书 SHA-256 均匹配时给 loopback 写入固定 marker；应用仍重验实际 loopback TCP peer、marker、主 Host、明确授权的 HTTPS 别名和客户端 IP。普通账号 HTTP 写入仍强制同源 Origin；Socket/账号绑定也校验，旧内核同源轮询可用精确同源 Referer。无可靠来源的备用请求不能冒充登录用户。不同客户端的账号/反馈限流分开。应用不向客户端回显私有配置；备用的 `/api/info` 不返回 LAN 地址。
4. `edge.Caddyfile` 仅用于准确指定的两个备用 HTTPS 域名。保留现有诊断路径；`import edge_routes` 用于替换最终 503。备机直接连接主站现有公网 IP:443（`RELAY_CONNECT`），指定私有 SNI（`RELAY_SNI`）和同名 Host（`RELAY_AUTHORITY`，默认端口无需附 443）。验证主站专用证书，并携带仅在该备机持有私钥的客户端证书。入口覆写来源标头，删除客户端伪造的 verified marker。绝不跳过 TLS 验证、篡改浏览器 Origin、共享 Cookie；上游的 HTTP/3 Alt-Svc 不透传。保持现有 h1/h2、不要顺带改 DNS、QUIC、防火墙或麦克风方案。
5. 可选缓存：运行 `node scripts/pilot-warm-immutable.mjs https://<主站> <本地暂存目录>`；只接受同一健康版本的公共带指纹 JS/CSS 的 raw/gzip/br 三套字节，校验解压 SHA，拒绝私有响应等。根据**成功**的 `manifest.json` 将 `PUBLIC_FINGERPRINT_DIR` 设为对应暂存子目录（内含 assets），将 `PUBLIC_FINGERPRINT_PATHS` 设为 manifest 里的精确相对网址，以空格分隔。不要用 `/assets/*`、目录浏览或任意 URL 缓存。无缓存时用一个存在的空目录及一个不存在的固定占位指纹路径。只对 GET/HEAD 且实际存在的清单文件本地响应；其余回源。更新失败继续旧配置，不能发布半套或删除仍被引用的静态文件。HTML、账号/API、语音、Socket.IO 都不缓存；不要记录请求 body、查询 token 或认证头。
6. 先离线复制当前配置与账号/房间备份，给线上配置跑 `caddy validate --config <候选完整文件> --adapter caddyfile`，以实际版本兼容为准。**本任务没有获准做任何正式站部署或重启**。获得独立授权与维护时段后，先确保主站单入口仍正常，确认主站专用 relay 的 mTLS 身份和标头负例，再开备用供私测；合成专用账号与仅测试人员的房间，不使用真实玩家账号。验收成功才考虑公开 Render 备用按钮。
7. 验收：国内移动、联通、电信，各两位，晚高峰原线路与备用对照；先确认证书与首屏，再测开房/邀请、出牌、同入口刷新/锁屏或切流量后回原座位、双向真机语音且至少一人用流量、两端登录后历史对应、普通反馈到达管理员侧。记录手机/内核/运营商、是否使用加速器、时间、失败发生在 DNS/TLS/加载/进房哪一步。不要传凭据或真实进度给测试者。

**回退顺序：** 隐藏未通过验收的备用公开按钮；备用恢复“诊断路由 + 游戏根 503”旧配置；保留全部主站数据，待已切入的测试房间退出后再移除主站的备用环境变量和专用 relay TLS 站点（立即撤销该客户端证书信任），恢复原主站 Caddy 配置，验证主站开房、主站登录/反馈、语音和健康。不要删除账号表、存档、令牌或主站 Cookie。

## mTLS 证书准备（只交换公开证书）

使用专用固定 SNI，例如 `relay-zailai.invalid`，不是玩家网址，不要求 DNS 或新的公网证书。以下为**示例生成方式**，分别在各自机器上执行；先检查备份、账号权限和证书目录都不与现有公网证书相混。不要执行覆盖（新版本目录/文件名），通过控制台只传输公开 PEM、核验 SHA256 指纹。在 TAT 或聊天中绝不显示、复制、上传私钥。

主站生成专用 relay 证书（SNI 和 SAN 精确相同；现有主域公网证书不动）：
```sh
umask 077
# 在仅 root 可写、Caddy 服务可读取的专用目录（非网站静态文件目录）执行；不覆盖旧文件
test ! -e relay-key.pem && test ! -e relay-cert.pem &&
openssl req -x509 -newkey rsa:3072 -nodes -sha256 -days 90 \
  -subj '/CN=relay-zailai.invalid' -addext 'subjectAltName=DNS:relay-zailai.invalid' \
  -addext 'basicConstraints=critical,CA:TRUE' -addext 'keyUsage=critical,digitalSignature,keyCertSign' \
  -addext 'extendedKeyUsage=serverAuth' -keyout relay-key.pem -out relay-cert.pem
openssl x509 -in relay-cert.pem -noout -fingerprint -sha256 -enddate
```
备机生成专用客户端证书（与备机对玩家开放的公开证书完全独立）：
```sh
umask 077
test ! -e edge-key.pem && test ! -e edge-cert.pem &&
openssl req -x509 -newkey rsa:3072 -nodes -sha256 -days 90 \
  -subj '/CN=zailai-backup-edge' \
  -addext 'basicConstraints=critical,CA:TRUE' -addext 'keyUsage=critical,digitalSignature,keyCertSign' \
  -addext 'extendedKeyUsage=clientAuth' -keyout edge-key.pem -out edge-cert.pem
openssl x509 -in edge-cert.pem -noout -fingerprint -sha256 -enddate
```

- 主站只把 **relay-cert.pem** 公钥通过独立可信管理控制台交给备机，备机只把 **edge-cert.pem** 公钥交给主站；两台核对指纹（绝非复制私钥）。专用目录 root 管理、Caddy 服务账户或组只读；私钥权限 0640 或更严，不可被 Web 目录对外服务。保留现有自动 HTTPS 的公网域名策略。
- 主站 Caddy 2.10.2 专用站点示例（将路径参数替换为绝对路径，实际部署前先跑完整配置 `caddy validate`）：
  ```caddyfile
  https://{$RELAY_AUTHORITY} {
      tls {$RELAY_SERVER_CERT} {$RELAY_SERVER_KEY} {
          client_auth {
              mode require_and_verify
              trust_pool file {$EDGE_CLIENT_CERT}
          }
      }
      import relay_authenticated
  }
  ```
  `EDGE_CLIENT_SHA256` 用 edge-cert.pem 的 SHA256 指纹小写 64 个十六进制字符（去掉冒号）；relay 处理片段二次核对叶证书指纹。保留 Caddy 的严格 SNI/Host 检查（mTLS 会自动启用；禁止 `insecure_off`），两个站点正常用户仍无需客户端证书认证。备机 Caddy 2.6.2 使用片段的 `tls_trusted_ca_certs`；两台实机 Caddy 版本与本机混合版测试一致。两个证书是独立专用自签信任锚，不是系统全局根；无需任何浏览器安装证书。
- 候选配置证书检查：先用普通客户端请求主域 /api/ping（成功），直接对专用 relay SNI 连接且不发送客户证书（TLS 拒绝），错误客户证书（TLS 拒绝），SNI/Host 错配（拒绝）。再从备机用正确客户证书并使用已校验的服务器证书，访问公开 /api/info；仅这一路从应用看到允许的备用 publicUrl。用伪造三种内部标头打主站公开域，`/api/info` 仍返回主站，伪造 Origin 的账号 POST/握手拒绝；不测试真实账号。专用 SNI 不公开给玩家，不在诊断页或分享链接中显示。
- 每天检查证书有效期，例如 `openssl x509 -checkend 1209600 -noout -in <cert>`，14 天内到期则提醒。轮换：先在原机器生成新证书、新私钥（保留旧件），重新只交换两个公开证书并核验；先将备机设诊断模式，私测结束后在受控窗口用新公钥/指纹/私钥配置原子替换，跑 validate、重新私测。切记旧信任不应保留，旧客户端证书必须立即 TLS 拒绝；主站公网证书/服务不改。如怀疑备机失陷，立即关闭 relay 站点，断开备用并恢复诊断 503，删除对旧客户端证书的信任，再独立轮换并重测。不要删主站存档或账号。
- 该方案唯一机间秘密为各自私钥，管理员控制台可记录公开 PEM 和指纹。不需共享字符串密码或把机间凭据放入HTTP请求。不要启用 Caddy 的 TLS secrets 日志；不要记录请求体、认证 Header、Cookie 或完整含私人 token 的 URL。

## 自行复测（本机专用）

- Node 24、npm 依赖、Caddy 2.6.2 + 2.10.2、OpenSSL、Playwright Chromium/Edge。先 `npm ci`、`npm run build`、`npm run typecheck`。
- `npx vitest run apps/server/test/entry-policy.test.ts apps/server/test/accounts.test.ts`。
- `CADDY_BIN`（备机）、`CADDY_PRIMARY_BIN`（主站）、`OPENSSL_BIN`、`PW_CHROME` 可指定本机可执行文件；运行 `node scripts/verify-backup-entry.mjs`。脚本创建隔离临时目录、临时证书、随机本地端口，所有站点都绑 127.0.0.1。没有导入真实数据库、没有 GitHub 反馈转发凭据，不访问线上账号。浏览器用 .test 域名、临时 profile 与假麦克风，P2P 限本机、无真实 TURN。验收截图在 `output/backup-entry-test/`（不提交）。
- 本地测试中同一个 loopback HTTPS 主站端口使用独立 SNI 和专用 mTLS，备机作为第二个独立 Caddy 进程回源；不依赖或声称验证真实 NAT 出口 IP。开发人员可复测同入口刷新、跨入口同桌、登录隔离及账号进度；真实大陆路由、微信音频焦点、iOS 真机后台、TURN/NAT、长时/并发压力、真实 Render 发布及实际发往 GitHub 的反馈均不在本地结果范围。
