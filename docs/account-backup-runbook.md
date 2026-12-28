# 腾讯服务器：账号库一致性备份与恢复（发布前必做）

截至本次核查，仓库未包含腾讯服务器的 systemd 备份计时器、实际备份脚本、服务器目录或凭据。旧文档的 /var/data 指 Render，**不能拿来当成腾讯路径**。生产部署人须先确认实际部署、账号库路径及已有备份脚本，以下不操作在线服务器。

## 一、仅检查当前目录，不输出密钥

将 SERVICE 替换为实际站点应用服务名（从 systemctl list-units --type=service 和现有部署记录确认，不猜测）。以下命令仅从应用进程环境中提取 DBD_DATA_DIR，一个路径字段；不会输出其他环境变量。

~~~bash
SERVICE='经核实的站点服务名.service'
PID="$(systemctl show -p MainPID --value "$SERVICE")"
test "$PID" -gt 1 || { echo '应用未运行或服务名不正确'; exit 1; }
APP_ROOT="$(sudo readlink -f "/proc/$PID/cwd")"
NODE="$(sudo readlink -f "/proc/$PID/exe")"
APP_USER="$(sudo stat -c %U "/proc/$PID")"
APP_GROUP="$(sudo stat -c %G "/proc/$PID")"
DATA_DIR="$(sudo python3 - "$PID" <<'PY'
import os,sys
p=sys.argv[1]
with open(f'/proc/{p}/environ','rb') as f:
    env=f.read().split(b'\0')
v=next((x[len(b'DBD_DATA_DIR='):].decode() for x in env if x.startswith(b'DBD_DATA_DIR=')),None)
if not v: raise SystemExit('未设置 DBD_DATA_DIR，禁止启用生产账号')
print(os.path.realpath(os.path.join(os.readlink(f'/proc/{p}/cwd'),v)))
PY
)"
PERSIST_ROOT="$(dirname "$DATA_DIR")"
ACCOUNT_DB="$PERSIST_ROOT/accounts.sqlite"
printf '应用目录：%s\n数据目录：%s\n账号库：%s\n运行用户：%s\n' "$APP_ROOT" "$DATA_DIR" "$ACCOUNT_DB" "$APP_USER"
systemctl list-timers --all | grep -Ei 'backup|snapshot|nian|boardgame' || true
~~~

以现有服务实际配置为准。账号库路径是 main.ts 中确定的公式：resolve(DBD_DATA_DIR)/../accounts.sqlite；这与房间存档使用同一持久卷。检查该卷是否有足够空间、权限和备份保留策略。确认反代可信地追加 X-Forwarded-For，DBD_PUBLIC_URL 为正式 HTTPS 地址。

## 二、先在临时目录验证命令（不接触在线账号库）

仓库 CI 的 accounts.test.ts 已在临时数据目录创建测试账号和 2–5 人深海进度，运行真实 CLI 快照、校验、恢复副本及清空会话，核验 0600 权限及重复恢复目标拒绝。可在服务器的应用版本目录重复纯测试：

~~~bash
cd "$APP_ROOT"
"$NODE" --import tsx ./node_modules/vitest/vitest.mjs run apps/server/test/accounts.test.ts
~~~

该测试不读取现网 data，不访问公网；使用 tmpdir 创建独立 SQLite 库，结束后清理。生产只安装运行依赖、没有 vitest 时，使用本次 GitHub CI 结果，并在发布后执行下节快照校验；不要因此安装额外包到线上。

## 三、将一致性快照接入现有定时备份

找到真实定时器/脚本（systemctl cat 已核实的备份服务，注意不把密钥发给任何人），保留原有房间、统计、反馈等备份行为；在备份脚本内新增以下逻辑，并用现有锁避免重复执行。

~~~bash
# 此段在现有备份服务中运行。变量均来自上一步或已确认的服务配置。
set -eu
umask 077
test -f "$ACCOUNT_DB" || { echo '账号库缺失，停止本次备份并报警'; exit 1; }
STAGE="$(mktemp -d)"
trap 'rm -rf -- "$STAGE"' EXIT
chown "$APP_USER:$APP_GROUP" "$STAGE"
chmod 700 "$STAGE"
(
  cd "$APP_ROOT"
  sudo -u "$APP_USER" "$NODE" --import tsx scripts/backup-account-db.mts "$ACCOUNT_DB" "$STAGE/accounts.sqlite"
  sudo -u "$APP_USER" "$NODE" --import tsx scripts/backup-account-db.mts --check "$STAGE/accounts.sqlite"
)
test "$(stat -c %a "$STAGE/accounts.sqlite")" = 600
~~~

使用 Node 24 自带 SQLite online backup API，快照是单独、已提交且通过 integrity_check / foreign_key_check 的数据库，不打包正在写入的原始 accounts.sqlite 或任何 -journal/-wal/-shm。账号服务使用 DELETE 日志模式、FULL 同步；不要依赖日志模式做热 cp。

若原备份确为以 $PERSIST_ROOT 为归档根（原归档有 ./rooms 等目录），并且产出 tar.gz，可按如下格式追加快照；若原有归档根不同，保持现有成员路径，在其相应位置放一致性快照，不能盲目替换已有备份脚本：

~~~bash
# OUTPUT 是已有备份流程本次生成的完整归档目标（应在持久数据目录外）。
# 若既有备份包含额外数据源，保留其原 tar 参数，只排除原始账号库、再追加该快照。
TARTMP="$STAGE/archive.tar"
tar -cf "$TARTMP" --exclude='./accounts.sqlite' --exclude='./accounts.sqlite-journal' --exclude='./accounts.sqlite-wal' --exclude='./accounts.sqlite-shm' -C "$PERSIST_ROOT" .
tar -rf "$TARTMP" -C "$STAGE" ./accounts.sqlite
gzip -c "$TARTMP" > "$OUTPUT.tmp"
test "$(tar -tzf "$OUTPUT.tmp" | grep -cx './accounts.sqlite')" = 1
if tar -tzf "$OUTPUT.tmp" | grep -Eq '(^|/)accounts.sqlite-(journal|wal|shm)$'; then
  echo '发现不允许的裸 SQLite 日志'; exit 1
fi
chmod 600 "$OUTPUT.tmp"
mv -T "$OUTPUT.tmp" "$OUTPUT"
~~~

保留原有异地/加密备份、失败告警与轮转。账号快照包含密码哈希与私人游玩历史，绝不上传公开 GitHub 或网页目录。确认实际新归档中旧房间成员仍完整，试解包一份并对账号成员运行 --check。首次部署后应用启动创建账号库，再启动备份，不要把“库缺失”当通过。

## 四、只在有真实恢复需求且授权停机时使用

1. 选通过校验的最新私有备份。将 ./accounts.sqlite 解压到权限 0700 的新临时目录，检查非符号链接，并校验源。若档案不含账号成员，不要覆盖现网账号库。
2. 生成一个**尚不存在**的恢复准备副本；工具会拒绝覆盖已存在路径、检查完整性、清空全部旧登录会话、原子发布 0600 副本。原备份不改动。

~~~bash
RESTORE_DIR="$(mktemp -d)"
chmod 700 "$RESTORE_DIR"
tar -xzf "$ARCHIVE" -C "$RESTORE_DIR" --no-same-owner --no-same-permissions ./accounts.sqlite
test -f "$RESTORE_DIR/accounts.sqlite" && test ! -L "$RESTORE_DIR/accounts.sqlite"
cd "$APP_ROOT"
"$NODE" --import tsx scripts/backup-account-db.mts --check "$RESTORE_DIR/accounts.sqlite"
"$NODE" --import tsx scripts/backup-account-db.mts --restore-copy "$RESTORE_DIR/accounts.sqlite" "$RESTORE_DIR/prepared.sqlite"
~~~

3. 恢复旧备份可能复活备份之后被删除的账号，或丢失备份以后创建的账号/历史。不要因为一次网络故障恢复旧库。恢复人必须审查备份时间和已知删除记录，尽可能使用最新快照，并先保留当前健康库的一致性备份。若无当前健康库、无后续删除记录，明确记录不能保证恢复旧快照中已删除账号不会复活，不能自动恢复。

4. **以下操作只在用户明确授权维护窗口、应用确认停止、原库已另存可恢复副本后由运维执行**，不要在运行中替换：

~~~bash
# 当前库正常时先做 pre-restore 快照；应保存到独立私有备份目录，不是网页目录。
cd "$APP_ROOT"
"$NODE" --import tsx scripts/backup-account-db.mts "$ACCOUNT_DB" "$RESTORE_DIR/pre-restore.sqlite"
sudo systemctl stop "$SERVICE"
test "$(systemctl show -p MainPID --value "$SERVICE")" = 0
for suffix in -journal -wal -shm; do
  test ! -e "$ACCOUNT_DB$suffix" || { echo '旧库日志尚存：停止恢复，先处理旧库恢复'; exit 1; }
done
TMP_RESTORE="$(mktemp "$PERSIST_ROOT/.account-restore.XXXXXX")"
sudo install -m 600 -o "$APP_USER" -g "$APP_GROUP" "$RESTORE_DIR/prepared.sqlite" "$TMP_RESTORE"
sudo mv -T "$TMP_RESTORE" "$ACCOUNT_DB"
sudo systemctl start "$SERVICE"
~~~

启动后查 /api/health，核对无异常日志；之前账号会话都应失效，用户重新登录，自己的历史/收藏/个人进度应恢复。不要用真实用户密码做自动验证。现网备份脚本、路径、服务名、计时器均待部署人实核，**此 PR 不更改生产服务器**。
