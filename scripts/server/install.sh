#!/usr/bin/env bash
# 在一台全新的 Ubuntu 22.04 / 24.04 服务器上装好桌游网站（测试站和正式站通用）。
# 用法：sudo bash install.sh            没有域名，用 <IP>.sslip.io 这个现成地址，自动带 https
#       sudo bash install.sh 你的域名    域名要先解析到这台服务器
# 可以重复运行：房间数据、管理密钥都会保留。以后更新网站：sudo zhuoyou-update
set -euo pipefail

REPO=https://github.com/zhangkeyu354-ctrl/nian.git
APP=/opt/zhuoyou          # 代码
DATA=/var/lib/zhuoyou     # 房间和统计，更新时不动
ENVFILE=/etc/zhuoyou.env  # 设置和密钥，只有管理员能读
CADDY_VERSION=2.10.2
say() { printf '\n==> %s\n' "$*"; }
die() { printf '\n没装成：%s\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || die "请在命令前面加 sudo 再运行"
. /etc/os-release
[ "${ID:-}" = ubuntu ] || die "这个脚本只支持 Ubuntu，当前是 ${PRETTY_NAME:-未知系统}"
case "$(uname -m)" in
  x86_64) NODE_ARCH=x64 CADDY_ARCH=amd64 ;;
  aarch64) NODE_ARCH=arm64 CADDY_ARCH=arm64 ;;
  *) die "不支持的处理器 $(uname -m)" ;;
esac

SITE=${1:-}
if [ -z "$SITE" ]; then
  IP=$(curl -4fsS --max-time 15 https://checkip.amazonaws.com | tr -d '[:space:]')
  [[ "$IP" =~ ^[0-9]+(\.[0-9]+){3}$ ]] || die "查不到这台服务器的公网 IP"
  SITE="${IP//./-}.sslip.io"
fi
[[ "$SITE" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])$ ]] || die "域名写法不对：$SITE（不要带 https:// 和斜杠）"

say "安装系统工具"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl ca-certificates xz-utils >/dev/null

if [ ! -e /swapfile ] && [ "$(awk '/MemTotal/{print $2}' /proc/meminfo)" -lt 6000000 ]; then
  say "加 2 GB 备用内存，打包网页时不会内存不够"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile \
    && echo '/swapfile none swap sw 0 0' >> /etc/fstab || { rm -f /swapfile; echo "没加成，继续装"; }
fi

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT

say "安装 Node 24"
curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt -o "$TMP/node.sums"
NODE_FILE=$(awk '{print $2}' "$TMP/node.sums" | grep -E "^node-v24[0-9.]*-linux-$NODE_ARCH\.tar\.xz$")
curl -fsSL "https://nodejs.org/dist/latest-v24.x/$NODE_FILE" -o "$TMP/$NODE_FILE"
(cd "$TMP" && grep " $NODE_FILE\$" node.sums | sha256sum -c --quiet) || die "Node 下载不完整，请重新运行"
rm -rf /opt/node24 && mkdir -p /opt/node24
tar -xJf "$TMP/$NODE_FILE" -C /opt/node24 --strip-components=1

say "安装 Caddy（负责 https 证书）"
CADDY_FILE=caddy_${CADDY_VERSION}_linux_${CADDY_ARCH}.tar.gz
CADDY_URL=https://github.com/caddyserver/caddy/releases/download/v$CADDY_VERSION
curl -fsSL "$CADDY_URL/$CADDY_FILE" -o "$TMP/$CADDY_FILE"
curl -fsSL "$CADDY_URL/caddy_${CADDY_VERSION}_checksums.txt" -o "$TMP/caddy.sums"
(cd "$TMP" && grep " $CADDY_FILE\$" caddy.sums | sha512sum -c --quiet) || die "Caddy 下载不完整，请重新运行"
tar -xzf "$TMP/$CADDY_FILE" -C "$TMP" caddy
install -m 755 "$TMP/caddy" /usr/local/bin/caddy

say "准备账号和目录"
id zhuoyou >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin zhuoyou
install -d -o zhuoyou -g zhuoyou -m 750 "$DATA" "$DATA/rooms" "$DATA/caddy"
install -d -o zhuoyou -g zhuoyou -m 755 "$APP"
if [ ! -f "$ENVFILE" ]; then
  (umask 077; echo "STATUS_KEY=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')" > "$ENVFILE")
fi
# 流量不限量，图片直接由这台服务器发，不转去 GitHub
{ grep -vE '^(NODE_ENV|PORT|HOST|DBD_DATA_DIR|DBD_PUBLIC_URL|DBD_ROOM_IDLE_HOURS|ASSET_CDN_BASE)=' "$ENVFILE" || true
  cat <<EOF
NODE_ENV=production
PORT=3000
HOST=127.0.0.1
DBD_DATA_DIR=$DATA/rooms/dbd
DBD_PUBLIC_URL=https://$SITE
DBD_ROOM_IDLE_HOURS=24
ASSET_CDN_BASE=off
EOF
} > "$TMP/env"
install -m 600 "$TMP/env" "$ENVFILE"

cat > /etc/zhuoyou.Caddyfile <<EOF
$SITE {
	encode zstd gzip
	reverse_proxy 127.0.0.1:3000
}
EOF

cat > /etc/systemd/system/zhuoyou.service <<EOF
[Unit]
Description=zhuoyou board games
After=network-online.target
Wants=network-online.target
[Service]
User=zhuoyou
WorkingDirectory=$APP/current
EnvironmentFile=$ENVFILE
EnvironmentFile=-$APP/current/.release-env
ExecStart=/opt/node24/bin/node --import tsx apps/server/src/main.ts
Restart=always
RestartSec=2
TimeoutStopSec=20
NoNewPrivileges=true
ProtectSystem=full
PrivateTmp=true
[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/zhuoyou-web.service <<EOF
[Unit]
Description=zhuoyou https
After=network-online.target
Wants=network-online.target
[Service]
User=zhuoyou
Environment=XDG_DATA_HOME=$DATA/caddy XDG_CONFIG_HOME=$DATA/caddy
ExecStart=/usr/local/bin/caddy run --config /etc/zhuoyou.Caddyfile --adapter caddyfile
Restart=always
RestartSec=5
LimitNOFILE=1048576
AmbientCapabilities=CAP_NET_BIND_SERVICE
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
EOF

# 更新：新版本先在旁边装好、打包好，成功了才切过去；失败时线上继续用旧版
cat > /usr/local/bin/zhuoyou-update <<EOF
#!/usr/bin/env bash
set -euo pipefail
[ "\$(id -u)" = 0 ] || { echo "请在命令前面加 sudo 再运行"; exit 1; }
exec 9>/run/lock/zhuoyou-update.lock
flock -n 9 || { echo "已经有一个更新在跑"; exit 1; }
export PATH=/opt/node24/bin:\$PATH
BRANCH=\${1:-main}
NEW=$APP/release-\$(date +%Y%m%d%H%M%S)
as() { runuser -u zhuoyou -- env PATH="\$PATH" HOME=$DATA PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 "\$@"; }
trap '[ "\${DONE:-}" = 1 ] || { rm -rf "\$NEW"; echo "更新没成功，网站还是原来的版本"; }' EXIT
echo "==> 下载网站（几百 MB，要等一会儿）"
as git clone --quiet --depth 1 --branch "\$BRANCH" $REPO "\$NEW"
cd "\$NEW"
echo "==> 安装依赖"
as npm ci --ignore-scripts --no-audit --no-fund --silent
echo "==> 打包网页"
as npm run build >/tmp/zhuoyou-build.log 2>&1 || { tail -20 /tmp/zhuoyou-build.log; exit 1; }
echo "RENDER_GIT_COMMIT=\$(as git rev-parse HEAD)" > .release-env
OLD=\$(readlink -f $APP/current 2>/dev/null || true)
ln -sfn "\$NEW" $APP/current.new && mv -Tf $APP/current.new $APP/current
systemctl restart zhuoyou
for _ in \$(seq 60); do
  if curl -fsS --max-time 3 http://127.0.0.1:3000/api/health?lite=1 >/dev/null 2>&1; then
    DONE=1
    # 只留现在这版和上一版
    for d in $APP/release-*; do [ "\$d" = "\$NEW" ] || [ "\$d" = "\$OLD" ] || rm -rf "\$d"; done
    echo "==> 已更新到 \$(as git log -1 --format=%h)"
    exit 0
  fi
  sleep 1
done
echo "新版本没起来，换回上一版"
if [ -n "\$OLD" ]; then ln -sfn "\$OLD" $APP/current.new && mv -Tf $APP/current.new $APP/current; systemctl restart zhuoyou; fi
exit 1
EOF
chmod 755 /usr/local/bin/zhuoyou-update

# 自动更新：GitHub 上的 live 分支指到哪版，这台服务器就换到哪版。没有 live 分支时什么都不做
cat > /usr/local/bin/zhuoyou-auto <<EOF
#!/usr/bin/env bash
set -euo pipefail
WANT=\$(git ls-remote $REPO refs/heads/live | cut -f1)
[ -n "\$WANT" ] || exit 0
NOW=\$(sed -n 's/^RENDER_GIT_COMMIT=//p' $APP/current/.release-env 2>/dev/null || true)
[ "\$WANT" != "\$NOW" ] || exit 0
# 同一版失败过两次就不再试，免得一直占着处理器
FAILED=$DATA/auto-failed
touch "\$FAILED"
[ "\$(grep -cx "\$WANT" "\$FAILED" || true)" -lt 2 ] || exit 0
echo "开始更新到 \$WANT"
/usr/local/bin/zhuoyou-update live || { echo "\$WANT" >> "\$FAILED"; exit 1; }
rm -f "\$FAILED"
EOF
cat > /etc/systemd/system/zhuoyou-auto.service <<EOF
[Unit]
Description=zhuoyou auto update
After=network-online.target
[Service]
Type=oneshot
ExecStart=/usr/local/bin/zhuoyou-auto
Nice=15
IOSchedulingClass=idle
EOF
cat > /etc/systemd/system/zhuoyou-auto.timer <<EOF
[Unit]
Description=zhuoyou auto update every 3 minutes
[Timer]
OnBootSec=3min
OnUnitInactiveSec=3min
[Install]
WantedBy=timers.target
EOF

# 每天凌晨 5 点（日本时间）备份房间和统计，留最近 7 份
cat > /usr/local/bin/zhuoyou-backup <<EOF
#!/usr/bin/env bash
set -euo pipefail
umask 077
mkdir -p $DATA/backup
OUT=$DATA/backup/rooms-\$(date +%Y%m%d-%H%M%S).tar.gz
# 有人在玩时文件会变，tar 返回 1 不算失败
tar -czf "\$OUT.part" -C $DATA rooms || [ \$? = 1 ]
gzip -t "\$OUT.part"
mv "\$OUT.part" "\$OUT"
ls -1 $DATA/backup/rooms-*.tar.gz | sort -r | tail -n +8 | xargs -r rm -f
EOF
cat > /etc/systemd/system/zhuoyou-backup.service <<EOF
[Unit]
Description=zhuoyou backup
[Service]
Type=oneshot
ExecStart=/usr/local/bin/zhuoyou-backup
Nice=15
IOSchedulingClass=idle
EOF
cat > /etc/systemd/system/zhuoyou-backup.timer <<EOF
[Unit]
Description=zhuoyou daily backup
[Timer]
OnCalendar=*-*-* 20:00:00 UTC
Persistent=true
[Install]
WantedBy=timers.target
EOF
chmod 755 /usr/local/bin/zhuoyou-auto /usr/local/bin/zhuoyou-backup

systemctl daemon-reload
systemctl enable --quiet zhuoyou zhuoyou-web
zhuoyou-update "${BRANCH:-main}"
systemctl restart zhuoyou-web
systemctl enable --quiet --now zhuoyou-auto.timer zhuoyou-backup.timer

say "等 https 证书（第一次要十几秒）"
for _ in $(seq 40); do
  if curl -fsS --max-time 5 "https://$SITE/api/health?lite=1" >/dev/null 2>&1; then
    printf '\n装好了。把这个网址发给 Claude：\n\n    https://%s\n\n' "$SITE"
    exit 0
  fi
  sleep 3
done
printf '\n网站装好了，但 https://%s 还打不开。\n请在腾讯云这台服务器的“防火墙”页，确认 80 和 443 端口是放行的，再运行一次：sudo systemctl restart zhuoyou-web\n' "$SITE"
exit 1
