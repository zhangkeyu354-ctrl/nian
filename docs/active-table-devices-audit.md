# 后台活跃对局参与数：适配器审计

- 新指标 `live.activeTableDevices` 是设备×牌桌的实时估计，不是独立自然人或人工证明的真实席位数。原 `live.site/playing/recent`、每日历史统计与公开 health 部署守卫完全保留。
- 已逐个审核 `allStores()` 的 76 个可玩协议（`party` 不计，传情画意/纽约伪画家由 `dp` 共用）。下面按协议代号列实际服务器绑定来源、可用名册及至少一个实际游戏操作事件。静态源代码审核不是 76 款全部端到端真人测试。
- `active-table-devices.test.ts` 机器校验注册表、游戏名称表、绑定覆盖、活动事件覆盖及各类型样例；对字段不可比、纯字符串/数字数组、未知字段和混合结构不武断排除。确认未入座、令牌失效、机器人、已知旁观名单才排除。
- 协议特殊：女巫镇单独只读查询鉴权绑定，不加入旧 Socket.IO 房间，因此不会改变旧统计；炸弹猫以 `seat(token)` 判断；聪明绝顶通过 `/clever` 命名空间 `command`；白蔷薇通过无冒号 `rose` 事件；画里有鬼的 `di:ink:batch` 也计，邀请预览/语音/全站提示/读版本/进房/重连/聊天不续时。
- 最近30分钟以本游戏发出的操作请求为活动证据，并尽量排除已识别的观战连接作为活动来源；不宣称规则引擎成功接受每个请求。服务器重启后新时钟等待本游戏操作请求重新开始。无稳定设备 Cookie 沿用旧网络+UA估算，极端缺少映射时用单连接退回；同网络同浏览器可能合并，不是精准自然人。
- 实际本地联机与浏览器验证见 `scripts/verify-active-table-devices.mts`：UNO、卡波、炸弹猫、女巫镇，以及管理状态页四尺寸；其他游戏仅静态/单元覆盖，未逐一端到端试玩。

| 代号 | 服务端适配器（apps/server/src） | Socket 绑定 | 名册与依据 | 代表活动事件 |
|---|---|---|---|---|
| `ab` | `abraca-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `ab:act` |
| `ag` | `ag-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `ag:act` |
| `avalon` | `arthur-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `avalon:action` |
| `aw` | `abraca-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `aw:act` |
| `az` | `az-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `az:action` |
| `ba` | `ba-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `ba:action` |
| `bb` | `bb-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `bb:act` |
| `bf` | `bf-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；另外 file.seats 真英雄席位 | `bf:command` |
| `ca` | `ca-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `ca:act` |
| `cb` | `cb-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；file.lineup 为本局 ID/含 id 对象 | `cb:command` |
| `clever` | `clever.mjs` | 闭包 code/mine + connections；join 在座位校验后 | 不读私有闭包，按桌连接估算 | `/clever → command {op: start/play/next/reroll/return}` |
| `cn` | `cn-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；file.lineup 为本局 ID/含 id 对象 | `cn:command` |
| `cr` | `cr-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `cr:act` |
| `cs` | `cs-sockets.ts / cs-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `cs:command` |
| `cz` | `cz-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `cz:command` |
| `dbd` | `main.ts / rooms.ts` | socket.data.room + seatId | 普通 file.players.playerId；preset file.seats.seatId | `game:command / room:lobby` |
| `dc` | `dc-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `dc:action` |
| `dd` | `dd-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `dd:action` |
| `di` | `di-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `di:action` |
| `dm` | `dm-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `dm:action` |
| `dp` | `drawing-rooms.ts (tp/fa)` | Room 对象 + Token | file.players 的 id 或 playerId/token | `dp:action` |
| `du` | `du-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `du:action` |
| `dy` | `dy-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `dy:act` |
| `ek` | `ek-rooms.ts / private-table.ts` | socket.data.ek {code,token} | PrivateTable.seat(token)，非机器人且合法才 ≥0 | `ek:act` |
| `fl` | `fl-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `fl:action` |
| `fn` | `fn-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `fn:act` |
| `fv` | `fv-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `fv:action` |
| `gc` | `gc-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `gc:act` |
| `gh` | `gh-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `gh:act` |
| `gm` | `gm-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；file.lineup 为本局 ID/含 id 对象 | `gm:command` |
| `hd` | `hd-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `hd:action` |
| `hg` | `hg-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `hg:act` |
| `hm` | `hm-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `hm:action` |
| `hw` | `hw-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `hw:action` |
| `itb` | `itb-rooms.ts` | socket.data.itb {code,id,token} | room.players 的 id/token | `itb:command` |
| `jx` | `jx-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `jx:action` |
| `kb` | `kb-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；file.lineup 为本局 ID/含 id 对象 | `kb:command` |
| `lc` | `lc-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；file.lineup 为本局 ID/含 id 对象 | `lc:command` |
| `ld` | `ld-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `ld:act` |
| `ll` | `ll-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `ll:act` |
| `lt` | `lt-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；file.lineup 为本局 ID/含 id 对象 | `lt:command` |
| `lv` | `lv-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `lv:act` |
| `ma` | `ma-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token | `ma:command` |
| `md` | `md-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `md:action` |
| `mi` | `mi-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `mi:act` |
| `mz` | `mz-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `mz:act` |
| `nd` | `nd-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `nd:action` |
| `nm` | `nm-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；file.lineup 为本局 ID/含 id 对象 | `nm:command` |
| `nn` | `nn-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `nn:action` |
| `pkm` | `pkm-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `pkm:act` |
| `pq` | `pq-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `pq:act` |
| `ps` | `ps-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `ps:action` |
| `quest` | `arthur-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `quest:action` |
| `rk` | `rk-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `rk:action` |
| `rose` | `rose.ts` | 闭包 active；join 在 token/入座后 | 不读私有闭包，按桌连接估算 | `rose {type: move/start/...}` |
| `rr` | `rr-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；file.lineup 为本局 ID/含 id 对象 | `rr:command` |
| `rt` | `rt-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `rt:action` |
| `sc` | `sc-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `sc:action` |
| `scout` | `scout-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `scout:action` |
| `sd` | `sd-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；file.lineup 为本局 ID/含 id 对象 | `sd:command` |
| `sk` | `sk-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `sk:action` |
| `sp` | `sp-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `sp:action` |
| `ss` | `ss-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `ss:action` |
| `ta` | `ta-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；file.lineup 为本局 ID/含 id 对象 | `ta:command` |
| `tc` | `tc-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `tc:action` |
| `tg` | `tg-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `tg:act` |
| `tt` | `tt-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `tt:act` |
| `tw` | `tw-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `tw:action` |
| `uc` | `uc-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `uc:act` |
| `un` | `un-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；file.lineup 为本局 ID/含 id 对象 | `un:command` |
| `we` | `we-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `we:act` |
| `wl` | `wl-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `wl:act` |
| `wm` | `wm-rooms.ts` | Room 对象 + Seat（部分另存 Token） | file.players 的 playerId/token；file.lineup 为本局 ID/含 id 对象 | `wm:command` |
| `wt` | `wt-rooms.ts` | 独立 bindings Map，不进入 Socket.IO 房间 | 当前 playerId + tokenHash 复核，且 state 非 over；独立统计 | `wt:action` |
| `ww` | `ww-rooms.ts` | Room 对象 + Token + PlayerId | file.players 的 id/token | `ww:action` |
| `xb` | `xb-rooms.ts` | Room 对象 + Token | file.players 的 id 或 playerId/token | `xb:command` |
