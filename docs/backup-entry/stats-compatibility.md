# 备用线路人数统计兼容修复（2026-12-30）

## 已核实的原因和边界

主站、两条备用线路使用同一个应用/同一份每日统计与实时状态。备用经双向 TLS 回源后，主站 Caddy 的 X-Forwarded-For 是真实上游备用机连接地址；原先统计报到和极少数拒绝设备 Cookie 的浏览器仍使用这个头部的第一项，造成不同备用用户共用每分钟 300 台新增设备的限流桶、相同浏览器 UA 的无 Cookie 客户端可能被误合并。

修复仅使用已验证的入口策略 entry.clientIP：主站公开 ingress 只用真实 TCP 连接地址，备用 ingress 只有专用 mTLS 验证成功后才能信实际客户端 IP；来路不可信或标头被伪造时不信其自报 IP。新逻辑不增加持久 IP、UA 或跨域 Cookie。历史汇总不回填、不重算。

现有口径继续保持：

- 正常浏览器设备随机 ID（同域 Cookie）优先，同浏览器同域重复打开去重。不同域名存储互不共享，实际是独立设备 ID；不能把人、设备、同网 IP 当成同一身份。
- 仅极少数无设备 Cookie 客户端沿用临时 IP+UA 回退估算，不用于恢复个人历史、跨域账户数据或真实唯一用户追踪。多人共享同一 NAT/UA 的这种回退仍可能近似合并。
- 实时全站在线、坐在牌桌上的不同设备、每张活跃牌桌各计一次参与设备（同设备坐两桌可算两个参与）定义不变。登录账号也不把多个实时设备强行合成一个。账户个人历史原先的服务端账号去重无改动。
- 旧 Render 仅显示迁移入口，不是另一个游戏后端；不将旧迁移页访问计成在线游戏玩家。

## 复测命令

Node24、Caddy 2.10.2（主）、2.6.2（备）、OpenSSL、Chromium/Edge：

`npm ci --ignore-scripts --no-audit --no-fund`、`npm run typecheck`、`npm run build`

`npx vitest run apps/server/test/stats.test.ts apps/server/test/entry-policy.test.ts apps/server/test/active-table-devices.test.ts apps/server/test/personal-play-history.test.ts apps/server/test/accounts.test.ts`

`node scripts/verify-backup-entry.mjs --stats-check`

最后一条使用本机两个独立真实 Caddy 进程、临时证书和数据目录、三个 .test 域；通过不同 loopback TCP 源发送实际报到与 Socket.IO 连接并核对隔离管理 API 的聚合数，之后执行原有真实浏览器对局、账号和语音回归。没有向线上主站或 GitHub 反馈提交请求，不使用生产令牌或真实账号。生产实际统计未改动、未重启；需另获批准和通过 CI 后上线。

本次结果：typecheck 与 build 通过；相关 5 个测试文件 134/134 通过。真实 mTLS 报到 300 台同一客户网络限流、换备用地址仍限、第二客户独立计、伪造标头与重复合法 Cookie 去重通过；真实无 Cookie WebSocket 三入口来路隔离通过；3 个不同设备、2 张活跃私桌、4 次设备×桌参与、同桌重复连接不增加均通过。原有普通/文字/语音三个真实浏览器完整局、刷新回座、账号同步/历史去重、旧轮询、反馈/管理隔离、错误配置回退均通过（语音为本机假麦克风10秒双向RTP，不代表大陆实机语音）。全程隔离本地夹具，退出码0。
