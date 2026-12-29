# 备用线路网络验证（2026-12-30 07:41–07:43 CST）

范围：只读公开诊断/资源与本机隔离HTTPS夹具，未配置或重启正式站、备用机或Render。当前正式版本1f1bc77；备用机当前为诊断用途（根路径503），不是公开游戏入口。

## 之前的腾讯优化继续保留
- 保留 Safari14/Chrome80/Firefox79/Edge80 构建目标、旧API回退、弱网诊断、可见范围封面加载与同源资源传输。备用入口只是同一后端的受控反向代理，不独立部署旧版本。
- 入口 HTML、API、Socket.IO/WebSocket 不做共享缓存，保持主站原有压缩。仅GET/HEAD访问验证过的指纹 JS/CSS 静态资源可本地缓存。禁止静态缓存 API、HTML、无内容指纹资产；缓存缺失直接代理。避免重复压缩及QUIC声明溢出。

## 首屏预热
从 live 主站获取无cookie的公共 immutable 项、源版本前后检查、SHA256逐一比对三种编码解压后的内容；缓存 staging 未完成不得启用。原始1,344,054B，gzip436,282B，Brotli349,384B；不改变画面、代码、数据及任何图片来源。现有主站已提供相同压缩，因此字节减少是相对raw，不是第二次压缩升级。
- main-D1mBjw5D.js: raw 1058269, gzip375436, br298819
- jsx-runtime-Wy9s6hX0.js: 8911/3384/3033
- defineProperty-Dh_H4_pV.js: 1377/714/614
- main-Df3fQ_fL.css: 275497/56748/46918
- 同一 main br 文件：两条线路 SHA256 32a282884731527f3a2837c59af5df99af0e8dd264bb4cd912768fcc92b6df50

本机隔离HTTPS夹具8/8：正常、源版本变化、private、Set-Cookie、不对的MIME、encoding不匹配、解压内容不一致、尺寸超限；异常均拒绝输出manifest。夹具只请求明确的同源入口资源，忽略健康/账户/无指纹/外域脚本作为缓存候选。

## 大陆相同节点午前读数
来源：https://www.jsdelivr.com/globalping?measurement=2btmb2VCm2ySxjwNu00021mFJ 与 https://www.jsdelivr.com/globalping?measurement=2AzBtPt5R6OJ1gUgj00021mFJ
- 复用昨夜10个大陆探测节点；9个在线节点两线路均HTTP 200；上海9929节点两边offline，不算线路失败。
- 正式/备用 TLS+HTTPS 完整健康请求时间（ms）：
  - 上海联通 667/506
  - 北京阿里 418/349
  - 杭州阿里 655/335
  - 北京腾讯 769/380
  - 长沙电信 904/436
  - 广州移动 551/71
  - 东莞电信 1338/1995
  - 成都腾讯 846/445
  - 济南 230/325
- 中位数667→380ms（-43%），7/9更快；地区/时段差异，不代表所有用户。为小体积健康响应，并非真实页面加载或长连接测试。
- 本机日本网络七次相同298819B完整br文件下载：主站中位数0.577s、备用0.655s；全部200，备用5/7较慢。夜间高峰另测，不能因此认定备用整体更快。
- 当前备用机器计划仅10Mbps外网带宽；100台同时首次下载350KB核心文件，理论至少28秒，尚不含封面、请求/协议/语音等，故备用不做默认入口，未做正式负载测试。

引用Caddy官方文档：https://caddyserver.com/docs/caddyfile/directives/file_server 与 https://caddyserver.com/docs/caddyfile/directives/reverse_proxy

## 安全上线门槛
1. 同源/不同源帐号、游戏座位重连、语音、异常Origin和入口头、限流等隔离测试全过，先确认出口真实IP。
2. 试验缓存只启用上述可审计文件；验证每种Content-Encoding、Vary、Cache-Control及响应字节，miss仍正确，不能缓存HTML/API/WS；开发期间仅在本机和新测试机。
3. 双入口后端还是腾讯正式服务器；腾讯服务器自身故障不能靠备用反向代理恢复。各地址访客浏览器本地数据相互独立；登录后可共享受支持的账号数据。
4. 真实三网晚高峰、有过打不开反馈的设备、微信、实际语音/长连必须验证，然后再申请用户批准是否开放Render搬家页备用入口。保持当前主站、Render配置不变。

附测（本机日本网络）HTTP/2：三轮两入口均协商 h2，6/6 文件和健康HTTP200，298819B SHA相同。主站连接建立后下载中位426ms、备用502ms；复用连接健康中位56ms/68ms（备用一次437ms）。备用线路仍需要实地测试；未启用HTTP3。
