import { readBroadcast, type SiteBroadcast } from "./site-broadcast.ts";
import { createRoomAdmission, emergencyRoomCap, installRoomAdmission, sampleRoomResources } from "./room-admission.ts";
import { deepSeaParty } from "./party-adapters/ds.ts";
import { attachDeepSea } from "./deep-sea-rooms.ts";
import { cutName } from "./name.ts";
import { coffeeParty } from "./party-adapters/cr.ts";
import { attachCr } from "./cr-rooms.ts";
import { attachAbraca } from "./abraca-rooms.ts";
import { abracaWhatParty, abracaWhoParty } from "./party-adapters/abraca.ts";
import { what } from "../../../packages/abraca/src/what.ts";
import { who } from "../../../packages/abraca/src/who.ts";
import { attachGh } from "./gh-rooms.ts";
import { grandHotelParty } from "./party-adapters/gh.ts";
import { attachMi } from "./mi-rooms.ts";
import { miamsParty } from "./party-adapters/mi.ts";
import { attachLd } from "./ld-rooms.ts";
import { landmarksParty } from "./party-adapters/ld.ts";
import { attachBb } from "./bb-rooms.ts";
import { attachEd } from "./ed-rooms.ts";
import { attachSky } from "./sky-rooms.ts";
import { attachTg } from "./tg-rooms.ts";
import { attachMb } from "./mb-rooms.ts";
import { attachGd } from "./gd-rooms.ts";
import { attachCt } from "./ct-rooms.ts";
import { attachMt } from "./mt-rooms.ts";
import { attachDy } from "./dy-rooms.ts";
import { attachFn } from "./fn-rooms.ts";
import { attachRose } from "./rose.ts";
import { attachHg } from "./hg-rooms.ts";
import { attachMz } from "./mz-rooms.ts";
import { attachMoa } from "./moa-rooms.ts";
import { attachWft } from "./wft-rooms.ts";
import { attachMq } from "./mq-rooms.ts";
import { attachBw } from "./bw-rooms.ts";
import { attachFc } from "./fc-rooms.ts";
import { theGangParty } from "./party-adapters/tg.ts";
import { mindbugParty } from "./party-adapters/mb.ts";
import { guandanParty } from "./party-adapters/gd.ts";
import { catanParty } from "./party-adapters/ct.ts";
import { muffinParty } from "./party-adapters/mt.ts";
import { collectParty } from "./party-adapters/dy.ts";
import { cubirdsParty } from "./party-adapters/fn.ts";
import { halliGalliParty } from "./party-adapters/hg.ts";
import { modernArtParty } from "./party-adapters/moa.ts";
import { wanderingTowersParty } from "./party-adapters/wft.ts";
import { notAHatParty } from "./party-adapters/mz.ts";
import { mascaradeParty } from "./party-adapters/mq.ts";
import { millionsParty } from "./party-adapters/bw.ts";
import { firstContactParty } from "./party-adapters/fc.ts";
import { partyOwnsRoom } from "./token-room-lifecycle.ts";
import { cleverParty } from "./party-adapters/clever.ts";
import { bombBustersParty } from "./party-adapters/bb.ts";
import { eternalDecksParty } from "./party-adapters/ed.ts";
import { skyTeamParty } from "./party-adapters/sky.ts";
import { attachGc } from "./gc-rooms.ts";
import { attachPq } from "./pq-rooms.ts";
import { petiquetteParty } from "./party-adapters/pq.ts";
import { attachTt } from "./tt-rooms.ts";
import { goodCopParty } from "./party-adapters/gc.ts";
import { takeTimeParty } from "./party-adapters/tt.ts";
import { attachWl } from "./wl-rooms.ts";
import { woodlandParty } from "./party-adapters/wl.ts";
import { attachLv } from "./lv-rooms.ts";
import { lasVegasParty } from "./party-adapters/lv.ts";
import { attachAg } from "./ag-rooms.ts";
import { agricolaParty } from "./party-adapters/ag.ts";
import { undercoverParty } from "./party-adapters/uc.ts";
import { werewordsParty } from "./party-adapters/we.ts";
import { attachWe } from "./we-rooms.ts";
import { attachUc } from "./uc-rooms.ts";
import { attachedRoomReclaim } from "./reclaim.ts";
import { markAlive, resumeSaves } from "./resume.ts";
import { runEngineClose } from "./engine-close.ts";
import { createServer } from "node:http";
import { AssetCdn } from "./asset-cdn.ts";
import { createSecurityObservation } from "./security-observation.ts";
import { htmlAssetPolicy } from "./asset-policy.ts";
import { assetManifest } from "../../../scripts/asset-fingerprint.mjs";
import { attachClever } from "./clever.mjs";
import { attachParty } from "./party.ts";
import {loadPkmPrivateFan} from "./pkm-fan-private.ts";
import { attachCascadia } from "./ca-rooms.ts";
import { caParty } from "./party-adapters/ca.ts";
import { BASE_CATALOG } from "../../../packages/shared/src/ca/ca-catalog.ts";
import { LANDMARK_EXPANSION_CATALOG } from "../../../packages/shared/src/ca/landmark-catalog.ts";
import { attachPkm } from "./pkm-rooms.ts";
import { pkmParty } from "./party-adapters/pkm.ts";
import * as pkmEngine from "../../../packages/splendor-pokemon/src/index.ts";
import { attachEkPreview } from "./ek-rooms.ts";
import { ekParty } from "./party-adapters/ek.ts";
import { locateRoom } from "./room-locator.ts";
import { attachVoice, iceServers, relayStatus, serveIce } from "./voice.ts";
import { doodleDashParty } from "./party-adapters/dd.ts";
import { twinsParty } from "./party-adapters/tw.ts";
import { dnupParty } from "./party-adapters/du.ts";
import { presagesParty } from "./party-adapters/ps.ts";
import { tucanoParty } from "./party-adapters/tc.ts";
import { harmoniesParty } from "./party-adapters/hm.ts";
import { azulParty } from "./party-adapters/az.ts";
import { spotsParty } from "./party-adapters/sp.ts";
import { nightNinjaParty } from "./party-adapters/nn.ts";
import { criminalDanceParty } from "./party-adapters/hd.ts";
import { flip7Party } from "./party-adapters/fl.ts";
import { attachFlip7V } from "./fv-rooms.ts";
import { flip7VParty } from "./party-adapters/fv.ts";
import { skullKingParty } from "./party-adapters/sk.ts";
import { jinxOParty } from "./party-adapters/jx.ts";
import { imTheBossParty } from "./party-adapters/itb.ts";
import { miaoDianParty } from "./party-adapters/md.ts";
import { huaWuYuParty } from "./party-adapters/hw.ts";
import { witsWagersParty } from "./party-adapters/ww.ts";
import { naodongParty } from "./party-adapters/nd.ts";
import { rummikubParty } from "./party-adapters/rk.ts";
import { sodaParty } from "./party-adapters/ss.ts";
import { magicalAthleteParty } from "./party-adapters/ma.ts";
import { codenamesParty } from "./party-adapters/cn.ts";
import { reflexRaceParty } from "./party-adapters/rr.ts";
import { karibaParty } from "./party-adapters/kb.ts";
import { sixNimmtParty } from "./party-adapters/nm.ts";
import { liarsTavernParty } from "./party-adapters/lt.ts";
import { wordMahjongParty } from "./party-adapters/wm.ts";
import { caboParty } from "./party-adapters/cb.ts";
import { splendorParty } from "./party-adapters/gm.ts";
import { splendorDuelParty } from "./party-adapters/sd.ts";
import { czParty } from "./party-adapters/cz.ts";
import { laCuentaParty } from "./party-adapters/lc.ts";
import { unoParty } from "./party-adapters/un.ts";
import { bossFightersParty } from "./party-adapters/bf.ts";
import { menaceParty } from "./party-adapters/ta.ts";
import { dyingMessageParty } from "./party-adapters/dm.ts";
import { blackAParty } from "./party-adapters/ba.ts";
import { crimeSceneParty } from "./party-adapters/cs.ts";
import { drawingParty } from "./party-adapters/drawing.ts";
import { xiabaiwangParty } from "./party-adapters/xb.ts";
import { dbdParty } from "./party-adapters/dbd.ts";
import { avalonRules, questRules } from "./arthur-engines.ts";
import { attachArthur } from "./arthur-rooms.ts";
import { avalonParty,questParty } from "./party-adapters/arthur.ts";
import { decryptoParty } from "./party-adapters/dc.ts";
import { soCloverParty } from "./party-adapters/sc.ts";
import { witchTownParty } from "./party-adapters/wt.ts";
import { existsSync, readFileSync, rmSync, statSync } from "node:fs";
import { gzipSync, brotliCompressSync, constants as zc } from "node:zlib";
import { createFeedback } from "./feedback.ts";
import { createStats, tokyoDay } from "./stats.ts";
import { deviceFromCookie, stranger, isStranger, type Device } from "./device.ts";
import { tableState } from "./table-state.ts";
import { deployedEntryPolicy } from "./entry-policy.ts";
import { createRouteProbe, ROUTE_PROBE_PATH } from "./route-probe.ts";
import { createAccounts } from "./accounts.ts";
import { createPersonalPlayHistory, historyMarker, historyTableState, type HistoryTable } from "./personal-play-history.ts";
import { countActiveTableDevices, eligibleTableConnection, isTableActivityEvent } from "./active-table-devices.ts";
import { createTableWatch, type TableSeen } from "./table-watch.ts";
import { GAME_NAMES, gameCodeOfRoom, statsGameName } from "./game-names.ts";
import { extname, join, normalize, resolve } from "node:path";
import { networkInterfaces } from "node:os";
import { fileURLToPath } from "node:url";
import { Server, type Socket } from "socket.io";
import QRCode from "qrcode";
import { attachDrawingParty } from "./drawing-rooms.ts";
import { RoomStore, errorText, type Room } from "./rooms.ts";
import { attachMagicalAthlete } from "./ma-rooms.ts";
import { attachSodaSmugglers } from "./ss-rooms.ts";
import { attachDnup } from "./du-rooms.ts";
import { attachTucano } from "./tc-rooms.ts";
import { attachHarmonies } from "./hm-rooms.ts";
import { attachAzul } from "./az-rooms.ts";
import { attachSpots } from "./sp-rooms.ts";
import { attachDoodleDash } from "./dd-rooms.ts";
import { attachLoveLetter } from "./ll-rooms.ts";
import { attachScout } from "./scout-rooms.ts";
import { attachRichTown } from "./rt-rooms.ts";
import { attachDrawingImpostor } from "./di-rooms.ts";
import { diPreviewOrigins } from "../../../packages/shared/src/di-invite.ts";
import { drawingImpostorParty } from "./party-adapters/di.ts";
import { attachPresages } from "./ps-rooms.ts";
import { attachSkullKing } from "./sk-rooms.ts";
import { attachNightNinja } from "./nn-rooms.ts";
import { attachCriminalDance } from "./hd-rooms.ts";
import { attachFlip7 } from "./fl-rooms.ts";
import { attachRummikub } from "./rk-rooms.ts";
import { attachDyingMessage } from "./dm-rooms.ts";
import { attachCodenames } from "./cn-rooms.ts";
import { attachReflexRace } from "./rr-rooms.ts";
import { attachXiabaiwang } from "./xb-rooms.ts";
import { attachWitchTown } from "./wt-rooms.ts";
import { attachNaodongScale } from "./nd-rooms.ts";
import { attachJinxO } from "./jx-rooms.ts";
import { attachTwins } from "./tw-rooms.ts";
import { attachDecrypto } from "./dc-rooms.ts";
import { attachSoClover } from "./sc-rooms.ts";
import { attachMiaoDian } from "./md-rooms.ts";
import { attachHuaWuYu } from "./hw-rooms.ts";
import { attachWitsWagers } from "./ww-rooms.ts";
import { attachKariba } from "./kb-rooms.ts";
import { attachSixNimmt } from "./nm-rooms.ts";
import { attachLiarsTavern } from "./lt-rooms.ts";
import { attachWordMahjong } from "./wm-rooms.ts";
import { attachCabo } from "./cb-rooms.ts";
import { attachSplendor } from "./gm-rooms.ts";
import { attachSplendorDuel } from "./sd-rooms.ts";
import { attachCz } from "./cz-rooms.ts";
import { attachLaCuenta } from "./lc-rooms.ts";
import { attachUno } from "./un-rooms.ts";
import { attachBlackA510K } from "./ba-rooms.ts";
import { attachBossFighters } from "./bf-rooms.ts";
import { attachMenace } from "./ta-rooms.ts";
import { attachImTheBoss } from "./itb-rooms.ts";
import { attachCrimeScene } from "./cs-sockets.ts";
import {
  EVENTS,
  type Ack,
  type CommandRequest,
  type CreateRoomRequest,
  type LobbyRequest,
  type RoomSnapshot,
} from "../../../packages/shared/src/protocol.ts";

const root = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "0.0.0.0";
const diInviteOrigins = HOST === "0.0.0.0" ? diPreviewOrigins(process.env.DI_PREVIEW_LAN_IPS, PORT) : [];
const WEB = resolve(process.env.DBD_WEB_DIR ?? join(root, "dist/web"));
// Private art is mounted only by the explicit loopback owner launcher; it never ships with dist/web.
const DATA = resolve(process.env.DBD_DATA_DIR ?? join(root, "data/rooms"));
/** 设了 DBD_DATA_DIR（线上指向 Render 硬盘）= 重启后存档还在，更新网站时对局能接着打 */
const KEEPS_ROOMS = !!process.env.DBD_DATA_DIR;
if (KEEPS_ROOMS) {
  const paused = resumeSaves(join(DATA, ".."));
  if (paused) console.log(`接回存档：停了 ${Math.round(paused / 1000)} 秒，各房间的倒计时已补上`);
}
const allowFixedSeed = process.env.DBD_ALLOW_FIXED_SEED === "1";
/** 外网链接（例如一键隧道生成的 https 地址）；设置后邀请二维码优先使用它 */
const PUBLIC_URL = (
  process.env.DBD_PUBLIC_URL ??
  process.env.RENDER_EXTERNAL_URL ??
  ""
).replace(/\/+$/, "");
/** 长时间无人操作的房间自动清理（默认 24 小时），不因开房容量而提前删对局。 */
const ROOM_IDLE_MS = Number(process.env.DBD_ROOM_IDLE_HOURS ?? 24) * 3600_000;
const feedback = createFeedback(resolve(process.env.FEEDBACK_FILE ?? join(DATA, "../feedback.jsonl")));
// 每日访问统计：长期只存每天的汇总数字，不存任何个人信息（见 stats.ts）
const stats = createStats(process.env.STATUS_KEY || process.env.FEEDBACK_KEY, KEEPS_ROOMS ? join(DATA, "../stats.json") : undefined);
void stats.load();
const entry = deployedEntryPolicy(PUBLIC_URL, process.env.DBD_BACKUP_ORIGINS, process.env.DBD_BACKUP_TRUST_VERIFIED_INGRESS);
const routeProbe = createRouteProbe(PUBLIC_URL, entry);
// 默认关闭：先在独立测试环境观察，CSP 不拦截合法网页资源。
const securityObservation = createSecurityObservation({
  enabled: process.env.DBD_SECURITY_OBSERVATION === "1",
  trustedOrigins: [PUBLIC_URL, ...(entry.enabled ? (process.env.DBD_BACKUP_ORIGINS ?? "").split(",").map(s => s.trim()) : [])],
  assetCdnBase: process.env.ASSET_CDN_BASE ?? "https://zhangkeyu354-ctrl.github.io/nian",
  hstsTrial: process.env.DBD_HSTS_TRIAL === "1",
});
const accounts = (() => { try { return createAccounts(join(DATA, "../accounts.sqlite"), PUBLIC_URL, entry); } catch { console.warn("账号服务暂时不可用；游客功能不受影响"); return null; } })();
// 不再把未过期存档数量当作正常玩家的开房门槛。仅管理员主动设置新的应急参数才限单游戏数量。
const MAX_ROOMS = emergencyRoomCap(process.env.DBD_EMERGENCY_GAME_ROOM_CAP);
const VERSION = (process.env.RENDER_GIT_COMMIT ?? "").slice(0, 7) || "local";

export function lanAddresses() {
  try {
    return Object.values(networkInterfaces())
      .flat()
      .filter(
        (i): i is NonNullable<typeof i> =>
          !!i && i.family === "IPv4" && !i.internal,
      )
      .map((i) => i.address);
  } catch {
    // Restricted containers can deny optional network-interface discovery.
    return [];
  }
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
};

const store = new RoomStore(DATA);
/**
 * 流量统计（2026-12-02）：从服务器启动起，各类内容发出去多少字节，显示在状态页。
 * 网页请求按实际发送字节算；游戏实时数据按事件名统计压缩前大小（WebSocket 压缩后实际约 1/5～1/10）。
 */
const TRAFFIC = { since: Date.now(), http: {} as Record<string, number>, ws: {} as Record<string, [number, number]> };
function httpKind(path: string, status: number) {
  if (status === 302) return "转发到 GitHub Pages";
  if (status === 304) return "缓存命中（304）";
  if (path.startsWith("/api/")) return "接口 " + path.slice(5).split("/")[0];
  if (path.startsWith("/socket.io")) return "实时连接（轮询兜底）";
  const e = extname(path);
  if (e === ".js" || e === ".css") return "网页代码";
  if (/\.(woff2?|ttf|otf)$/.test(path)) return "字体";
  if (/\.(png|jpe?g|webp|gif|svg|avif|mp3|ogg|wav|m4a)$/.test(path)) return "图片音效（未转发）";
  return "页面";
}
/** 管理密钥：用 Render 上已有的 FEEDBACK_KEY（也可单独设 STATUS_KEY）。没设密钥时详细状态谁都看不了。 */
function adminKeyOk(url: URL) {
  const key = process.env.STATUS_KEY || process.env.FEEDBACK_KEY;
  return !!key && url.searchParams.get("key") === key;
}
const http = createServer((req, res) => {
  // 写坏的地址（例如 /%）解析时会抛错，没人接住就会让整个服务器退出、所有人断线
  let url: URL, pathname: string;
  try {
    url = new URL(req.url ?? "/", "http://x");
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.statusCode = 400;
    res.end("bad request");
    return;
  }
  securityObservation.attachResponse(res, url.pathname);
  if (securityObservation.handleReport(req, res, url.pathname)) return;
  if (url.pathname === "/api/voice/ice" && req.method === "GET") {
    void serveIce(req, res);
    return;
  }
  {
    let n = 0;
    const w = res.write.bind(res), e = res.end.bind(res);
    const add = (c: unknown) => { if (c && typeof c !== "function") n += typeof c === "string" ? Buffer.byteLength(c) : (c as Buffer).length ?? 0; };
    res.write = ((c: unknown, ...a: unknown[]) => (add(c), (w as any)(c, ...a))) as typeof res.write;
    res.end = ((c?: unknown, ...a: unknown[]) => (add(c), (e as any)(c, ...a))) as typeof res.end;
    res.once("finish", () => { const k = httpKind(url.pathname, res.statusCode); TRAFFIC.http[k] = (TRAFFIC.http[k] ?? 0) + n + 200; });
  }
  // 只私下分享给朋友：不让搜索引擎收录
  res.setHeader("x-robots-tag", "noindex, nofollow");
  if (url.pathname === ROUTE_PROBE_PATH) { routeProbe(req, res, url); return; }
  if (url.pathname.startsWith("/api/account/")) {
    if(accounts) void accounts.handle(req,res,url.pathname);
    else {res.statusCode=503;res.setHeader("cache-control","no-store");res.setHeader("content-type","application/json; charset=utf-8");res.end(JSON.stringify({error:"账号服务暂时不可用，游客仍可正常游玩"}));}
    return;
  }
  if (url.pathname === "/api/di/lan-invite" && req.method === "GET") {
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.end(JSON.stringify({ origins: entry.alias(req) ? [] : diInviteOrigins }));
    return;
  }
  if (url.pathname === "/api/health" && url.searchParams.has("lite")) {
    // 页面每分钟检查新版本只需要版本号；完整健康信息约 3～4 KB，在线人多时很费流量
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.end(JSON.stringify({ ok: true, version: VERSION }));
    return;
  }
  if (url.pathname === "/api/health" && !adminKeyOk(url)) {
    // 2026-12-05：详细状态（谁在玩、房间、流量）只给知道管理密钥的人看。
    // 公开部分只留叫醒服务和自动部署要用的：版本号、在线人数。
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.end(JSON.stringify({ ok: true, version: VERSION, online: io.of("/").sockets.size, active: liveCounts().active, voiceRelay: relayStatus(), locked: true }));
    return;
  }
  if (url.pathname === "/api/health") {
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(
      JSON.stringify({
        ok: true,
        version: VERSION,
        // 当前连着游戏的人数（大厅不连）：自动部署只在 0 时进行，避免打断正在玩的人
        online: io.of("/").sockets.size,
        // 正在玩什么：每个有人连着的房间一行（只给游戏名和人数，不给房间号和昵称）
        playing: livePlaying(),
        // 30 分钟内有人操作过的房间里连着的人数：自动部署看这个，挂着不动的页面不再挡住更新
        active: liveCounts().active,
        // 去重后：在任意房间里的连接数（不管多久没操作）
        people: liveCounts().people,
        // 按设备去重：全站开着页面的、近 5 分钟来过的、坐在开了局的牌桌上的
        live: { site: siteNow.size, recent: siteRecent(), playing: atTables.size, activeTableDevices },
        // 语音中转是否可用（ok / missing / failed: 原因）
        voiceRelay: relayStatus(),
        // 每款游戏的房间数（全部游戏）
        games: roomStats(),
        securityObservation: securityObservation.snapshot(),
        traffic: { since: TRAFFIC.since, http: TRAFFIC.http, ws: Object.entries(TRAFFIC.ws).sort((a, b) => b[1][0] - a[1][0]).slice(0, 30) },
        assetCdn: { ok: !!assetCdn?.count, files: assetCdn?.count ?? 0, total: assetCdn?.total ?? 0, local: assetCdn?.local.slice(0, 12) ?? "", remote: assetCdn?.remote.slice(0, 12) ?? "", error: assetCdn?.error ?? assetCdnError },
        rooms: store.rooms.size,
        maRooms: maStore.rooms.size,
        cnRooms: cnStore.rooms.size,
        dmRooms: dmStore.rooms.size,
        rkRooms: rkStore.rooms.size,
        ssRooms: ssStore.rooms.size,
        duRooms: duStore.rooms.size,
        tcRooms: tcStore.rooms.size,
        spRooms: spStore.rooms.size,
        ddRooms: ddStore.rooms.size,
        psRooms: psStore.rooms.size,
        skRooms: skStore.rooms.size,
        nnRooms: nnStore.rooms.size,
        hdRooms: hdStore.rooms.size,
        flRooms: flStore.rooms.size,
        rrRooms: rrStore.rooms.size,
        xbRooms: xbStore.rooms.size,
        dpRooms: dpStore.rooms.size,
        llRooms: llStore.rooms.size,
        ekRooms: ekStore.rooms.size,
        caRooms: caStore.rooms.size,
        pkmRooms: pkmStore.rooms.size,
        scoutRooms: scoutStore.rooms.size,
        rtRooms: rtStore.rooms.size,
        diRooms: diStore.rooms.size,
        ndRooms: ndStore.rooms.size,
        crRooms: crStore.rooms.size,
        ghRooms: ghStore.rooms.size,
        abRooms: abStore.rooms.size,
        awRooms: awStore.rooms.size,
        agRooms: agStore.rooms.size,
        ucRooms: ucStore.rooms.size,
        weRooms: weStore.rooms.size,
        jxRooms: jxStore.rooms.size,
        twRooms: twStore.rooms.size,
        avalonRooms:avalonStore.rooms.size, questRooms:questStore.rooms.size, dcRooms: dcStore.rooms.size,
        scRooms: scStore.rooms.size,
        mdRooms: mdStore.rooms.size,
        hwRooms: hwStore.rooms.size,
        wwRooms: wwStore.rooms.size,
        kbRooms: kbStore.rooms.size,
        nmRooms: nmStore.rooms.size,
        ltRooms: ltStore.rooms.size,
        wmRooms: wmStore.rooms.size,
        cbRooms: cbStore.rooms.size,
        gmRooms: gmStore.rooms.size,
        sdRooms: sdStore.rooms.size,
        czRooms: czStore.rooms.size,
        unRooms: unStore.rooms.size,
        lcRooms: lcStore.rooms.size,
        baRooms: baStore.rooms.size,
        bfRooms: bfStore.rooms.size,
        taRooms: taStore.rooms.size,
        csRooms: csStore.rooms.size,
        ...(wtStore
          ? { witchTown: { milestone: "M5_PHONE_UI", rooms: wtStore.size, fullGame: true } }
          : {}),
      }),
    );
    return;
  }
  if (url.pathname === "/api/admin/broadcast") {
    // 维护广播（2026-12-13）：只有知道管理密钥的人（站长本人）能发，其他人一律 403
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    const key = process.env.STATUS_KEY || process.env.FEEDBACK_KEY;
    if (req.method !== "POST" || !(adminKeyOk(url) || (key && req.headers.authorization === `Bearer ${key}`))) {
      res.statusCode = 403; res.end(JSON.stringify({ ok: false, error: "没有权限" })); return;
    }
    const chunks: Buffer[] = [];
    let bytes = 0;
    req.on("data", (c: Buffer) => {
      bytes += c.length;
      if (bytes <= 4000) chunks.push(c);
      else if (!res.writableEnded) { res.statusCode = 413; res.end(JSON.stringify({ ok: false, error: "通知内容太长" })); }
    });
    req.on("end", () => {
      if (res.writableEnded) return;
      try {
        const next = readBroadcast(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
        siteBroadcast = next;
        io.of("/site").emit("broadcast", next);
        res.end(JSON.stringify({ ok: true, broadcast: next }));
      } catch (err) {
        res.statusCode = 400;
        res.end(JSON.stringify({ ok: false, error: err instanceof SyntaxError ? "格式不对" : err instanceof Error ? err.message : "格式不对" }));
      }
    });
    return;
  }
  // 只给本机自动检查（scripts/verify-play.mts）用：某个房号的牌桌开局没有、局面有没有自己变。线上不设 DBD_PLAY_CHECK，这个地址不存在
  if (process.env.DBD_PLAY_CHECK === "1" && url.pathname === "/api/play-check") {
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify(playCheck(url.searchParams.get("room") ?? "")));
    return;
  }
  if (url.pathname === "/api/ping") {
    void stats.handlePing(req, res, entry.clientIP(req));
    return;
  }
  if (url.pathname === "/api/stats") {
    if (!adminKeyOk(url)) {
      res.statusCode = 403;
      res.end("{}");
      return;
    }
    stats.handleRead(res);
    return;
  }
  if (url.pathname === "/api/feedback") {
    void feedback.handle(req, res, url, entry.clientIP(req));
    return;
  }
  if (url.pathname === "/api/party/public" && req.method === "GET") {
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.end(JSON.stringify({ rooms: partyStore.listPublic() }));
    return;
  }
  if (url.pathname === "/api/locate" && req.method === "GET") {
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    const code = (url.searchParams.get("code") ?? "").trim().toUpperCase();
    const token = url.searchParams.get("token");
    const isRoomActive = (room: unknown): boolean => {
      if (!room || typeof room !== "object") return false;
      const r = room as Record<string, unknown>;
      const f = (r.file && typeof r.file === "object" ? r.file : r) as Record<string, unknown>;
      const st = (r.state && typeof r.state === "object" ? r.state : f) as Record<string, unknown>;
      const rawPhase = st.phase ?? r.phase ?? f.phase ?? (r.status && typeof r.status === "object" ? (r.status as Record<string, unknown>).type : r.status);
      const phase = typeof rawPhase === "string" ? rawPhase.toUpperCase() : "";
      if (phase === "OVER" || phase === "FINISHED" || phase === "GAME_OVER" || phase === "SETTLED" || r.finished === true || st.finished === true) return false;
      if (token) {
        const list = (Array.isArray(f.seats) ? f.seats : Array.isArray(f.players) ? f.players : Array.isArray(r.seats) ? r.seats : Array.isArray(r.players) ? r.players : Array.isArray(r.members) ? r.members : null) as Array<Record<string, unknown>> | null;
        if (list && list.length === 0) return false;
        if (list && list.some(s => s && typeof s.token === "string") && !list.some(s => s && s.token === token)) return false;
      }
      return true;
    };
    const has = (m: { get?: (k: string) => unknown; has?: (k: string) => boolean } | null | undefined) => {
      if (!m) return false;
      if (typeof m.get === "function") return isRoomActive(m.get(code));
      return !!m.has?.(code);
    };
    const games: [string, (code: string) => boolean][] = [
      ["dbd", () => has(store.rooms)],
      ["rose", c => roseStore.locate(c,token)],
      ...([ ["ma",maStore],["cn",cnStore],["dm",dmStore],["rk",rkStore],["ss",ssStore],["du",duStore],["tc",tcStore],["hm",hmStore],["az",azStore],["sp",spStore],["dd",ddStore],["ps",psStore],["sk",skStore],["nn",nnStore],["hd",hdStore],["fl",flStore],["fv",fvStore],["rr",rrStore],["xb",xbStore],["nd",ndStore],["cr",crStore],["gh",ghStore],["mi",miStore],["gc",gcStore],["tt",ttStore],["wl",wlStore],["bb",bbStore],["ed",edStore],["sky",skyStore],["tg",tgStore],["mb",mbStore],["gd",gdStore],["ct",ctStore],["mt",mtStore],["dy",dyStore],["fn",fnStore],["hg",hgStore], ["mz",mzStore],["moa",moaStore],["wft",wftStore],["mq",mqStore],["bw",bwStore],["fc",fcStore],["clever",cleverStore],["pq",pqStore],["lv",lvStore],["ld",ldStore],["ab",abStore],["aw",awStore],["ag",agStore],["uc",ucStore],["we",weStore],["jx",jxStore],["tw",twStore],["avalon",avalonStore],["quest",questStore],["dc",dcStore],["sc",scStore],["md",mdStore],["hw",hwStore],["ww",wwStore],["kb",kbStore],["nm",nmStore],["lt",ltStore],["wm",wmStore],["cb",cbStore],["gm",gmStore],["sd",sdStore],["cz",czStore],["un",unStore],["lc",lcStore],["rt",rtStore],["bf",bfStore],["ta",taStore],["crime-scene",csStore] ] as const).map(([game, source]): [string, (code: string) => boolean] => [game, () => has(source.rooms)]),
      ["tp", () => { const r = (dpStore.rooms as Map<string, {file?: {mode?: string}; finished?: boolean}>).get(code); return r?.file?.mode === "tp" && isRoomActive(r); }],
      ["fa", () => { const r = (dpStore.rooms as Map<string, {file?: {mode?: string}; finished?: boolean}>).get(code); return r?.file?.mode === "fa" && isRoomActive(r); }],
      ["wt", () => !!wtStore?.hasRoom(code)],
      ["ba", () => has(baStore.rooms)],
      ["di", () => has(diStore.rooms)],
      ["ll", () => has(llStore.rooms)],
      ["scout", () => has(scoutStore.rooms)],
      ["itb", () => has(itbStore.rooms)],
    ];
    games.push(["ca", c => caStore.locate(c, token)], ["ek", c => ekStore.locate(c, token)], ["pkm", c => pkmStore.locate(c, token)]);
    // 派对房里正在玩的游戏房号：带回派对房，不要单独进游戏（否则会被当成新玩家，多出第二、第三个自己）
    for (const [partyCode, partyRoom] of partyStore.rooms as Map<string, { members: unknown[]; status: { type: string; code?: string } }>) {
      if (partyRoom.members.length && partyRoom.status.type === "IN_GAME" && partyRoom.status.code === code) {
        const viaParty = { kind: "party" as const, url: `/?party=${partyCode}` };
        res.end(JSON.stringify({ code, matches: [viaParty], ...viaParty }));
        return;
      }
    }
    const found = locateRoom(code, { party: c => { if (!partyStore.rooms.get(c)?.members.length) return false; if (!token) return true; try { partyStore.auth(c, token); return true; } catch { return false; } }, games });
    if (!found.matches.length) { res.statusCode = 404; res.end(JSON.stringify({ error: "没找到这个房间，可能已经结束了", code: found.code, matches: [] })); }
    else res.end(JSON.stringify(found));
    return;
  }
  if (url.pathname === "/api/find-room") {
    // 大厅统一的「输入房间号加入」：告诉前端这个房间号属于哪个游戏
    res.setHeader("content-type", "application/json; charset=utf-8");
    const code = (url.searchParams.get("code") ?? "").trim();
    const up = code.toUpperCase();
    const games: string[] = [];
    const has = (m: { has?: (k: string) => boolean } | null | undefined) => !!m?.has && (m.has(code) || m.has(up));
    if (has(store.rooms)) games.push("dbd");
    if(roseStore.has(up)) games.push("rose");
    const pairs: [string, { rooms: Map<string, unknown> }][] = [
      ["ma", maStore], ["cn", cnStore], ["dm", dmStore], ["rk", rkStore], ["ss", ssStore], ["du", duStore], ["tc", tcStore], ["hm", hmStore], ["az", azStore], ["sp", spStore], ["dd", ddStore], ["ps", psStore], ["sk", skStore], ["nn", nnStore], ["hd", hdStore], ["fl", flStore], ["fv", fvStore],
      ["rr", rrStore], ["xb", xbStore], ["nd", ndStore], ["cr", crStore], ["gh", ghStore], ["mi", miStore], ["gc", gcStore], ["tt", ttStore], ["wl", wlStore], ["bb", bbStore], ["ed", edStore], ["sky", skyStore], ["tg", tgStore], ["mb", mbStore], ["gd", gdStore], ["ct", ctStore], ["mt", mtStore], ["dy", dyStore], ["fn", fnStore], ["hg", hgStore], ["mz", mzStore], ["moa", moaStore], ["wft", wftStore], ["mq", mqStore], ["bw", bwStore], ["fc", fcStore], ["clever", cleverStore], ["pq", pqStore], ["lv", lvStore], ["ld", ldStore], ["ab", abStore], ["aw", awStore], ["ag", agStore], ["uc", ucStore], ["we", weStore], ["jx", jxStore], ["tw", twStore], ["avalon", avalonStore],["quest",questStore],["dc", dcStore], ["sc", scStore], ["md", mdStore], ["hw", hwStore], ["ww", wwStore], ["kb", kbStore], ["nm", nmStore], ["lt", ltStore], ["wm", wmStore], ["cb", cbStore], ["gm", gmStore], ["sd", sdStore], ["cz", czStore], ["un", unStore], ["lc", lcStore], ["rt", rtStore], ["bf", bfStore], ["ta", taStore], ["crime-scene", csStore],
    ];
    for (const [g, st] of pairs) if (has(st.rooms)) games.push(g);
    const dp = (dpStore.rooms as Map<string, { file?: { mode?: string } }>).get(code) ?? (dpStore.rooms as Map<string, { file?: { mode?: string } }>).get(up);
    if (dp) games.push(dp.file?.mode === "fa" ? "fa" : "tp");
    if (wtStore?.hasRoom(code)) games.push("wt");
    if (has(diStore.rooms)) games.push("di");
    if (has(llStore.rooms)) games.push("ll");
    if(has(scoutStore.rooms)) games.push("scout");
    if (has(itbStore.rooms)) games.push("itb");
    if (caStore.findOrdinary(up)) games.push("ca");
    if (ekStore.findOrdinary(up)) games.push("ek");
    if (pkmStore.findOrdinary(up)) games.push("pkm");
    const pkmParent = [...partyStore.rooms.values()].find(r => r.members.length && r.status.type === "IN_GAME" && r.status.game === "pkm" && r.status.code === up)?.code;
    const parent = ekParent(up) ?? pkmParent ?? caParent(up);
    res.end(JSON.stringify({ code: up, games,
      ...(parent ? { party: parent, url: `/?party=${parent}` } : {}) }));
    return;
  }
  if (url.pathname === "/robots.txt") {
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end("User-agent: *\nDisallow: /\n");
    return;
  }
  if (url.pathname === "/api/info") {
    res.setHeader("cache-control", "no-store");
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(
      JSON.stringify({
        port: PORT,
        lan: entry.alias(req) ? [] : lanAddresses(),
        publicUrl: entry.alias(req) || PUBLIC_URL || null,
      }),
    );
    return;
  }
  if (url.pathname === "/api/qr") {
    const text = url.searchParams.get("text") ?? "";
    QRCode.toString(text.slice(0, 300), { type: "svg", margin: 1 }).then(
      (svg) => {
        res.setHeader("content-type", "image/svg+xml");
        res.end(svg);
      },
      () => {
        res.statusCode = 400;
        res.end();
      },
    );
    return;
  }
  // 静态文件：只允许读取前端构建目录，原版资料目录不会被提供
  let file = normalize(join(WEB, pathname));
  const missing = !file.startsWith(WEB) || !existsSync(file) || statSync(file).isDirectory();
  // 带扩展名的资源找不到时返回 404，绝不能用页面顶替（旧页面请求已不存在的脚本会变成白屏）
  if (missing && extname(url.pathname)) {
    res.statusCode = 404;
    res.setHeader("cache-control", "no-store");
    res.end("not found");
    return;
  }
  // 图片、音效等素材（含 /assets/ 下直接放的黎明杀机图片；构建产物 js/css 不在 public 里，不会被转发）：GitHub Pages 上这个文件和本机一样时，转发过去（省 Render 流量）
  if (!missing && assetCdn && !url.searchParams.has("direct") && assetCdn.serves(pathname)) {
    res.statusCode = 302;
    res.setHeader("location", assetCdn.base + url.pathname + url.search);
    // 带内容指纹（?v=）的地址内容永远不变，转向也可以记久一点，回访时少一次往返
    res.setHeader("cache-control", url.searchParams.has("v") ? "public, max-age=86400" : "public, max-age=3600");
    res.end();
    return;
  }
  // 离线版是单独的一套网页（/offline/），别拿大厅首页顶替
  const offline = /^\/offline(\/|$)/.test(url.pathname);
  if (missing) file = join(WEB, offline ? "offline/index.html" : "index.html");
  if (!existsSync(file)) {
    res.statusCode = 503;
    res.end("前端尚未构建，请先运行 npm run build");
    return;
  }
  res.setHeader(
    "content-type",
    MIME[extname(file)] ?? "application/octet-stream",
  );
  // 省流量（Render 免费方案每月 5GB）：
  // - 构建产物文件名带哈希，长期缓存；美术等资源缓存 7 天；页面本身每次都检查新版
  // - ETag：文件没变时只回 304，不重传内容
  // - 文本类文件 gzip 压缩（结果缓存在内存里）
  const st = statSync(file);
  const etag = `W/"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
  res.setHeader("etag", etag);
  // 页面本身不让任何浏览器留副本：微信内置浏览器会无视 no-cache，一直显示旧页面（2026-11-21 用户遇到）。
  // index.html 只有几 KB，脚本和样式文件名带哈希，仍然长期缓存，不影响流量。
  if (file.endsWith(".html")) {
    securityObservation.applyHtmlHeaders(res);
    if (!offline && file.endsWith("index.html") && req.method === "GET") stats.countOpen(req, res);
    res.setHeader("cache-control", "no-store, no-cache, must-revalidate, max-age=0");
    res.setHeader("pragma", "no-cache");
    res.setHeader("expires", "0");
  }
  else if (/-[A-Za-z0-9_-]{8}\.(js|css)$/.test(file))
    res.setHeader("cache-control", "public, max-age=31536000, immutable");
  // 大厅封面等带内容指纹（?v=）的素材：换图时地址会变，可以长期缓存，回访不再重新请求
  else if (offline) res.setHeader("cache-control", "no-cache"); // 后台脚本和清单每次都要拿最新的
  else if (url.searchParams.has("v") && /^\/assets\//.test(url.pathname))
    res.setHeader("cache-control", "public, max-age=31536000, immutable");
  else res.setHeader("cache-control", "public, max-age=604800, stale-while-revalidate=86400");
  if (req.headers["if-none-match"] === etag && !file.endsWith(".html")) {
    res.statusCode = 304;
    res.end();
    return;
  }
  // Runtime configuration, not build-time: compressed and plain HTML use the same policy.
  const readBody = () => {
    const raw = readFileSync(file);
    return file.endsWith(".html") ? htmlAssetPolicy(raw, process.env.ASSET_CDN_BASE, offline) : raw;
  };
  const textLike = /\.(js|mjs|css|html|json|svg|txt|webmanifest|map)$/.test(file);
  const ae = String(req.headers["accept-encoding"] ?? "");
  // brotli 比 gzip 再小约 15%～20%；结果缓存在内存里，只压一次
  if (textLike && /\bbr\b/.test(ae)) {
    let br = BR_CACHE.get(file);
    if (!br || br.etag !== etag) {
      const raw = readBody();
      br = { etag, body: brotliCompressSync(raw, { params: { [zc.BROTLI_PARAM_QUALITY]: 11, [zc.BROTLI_PARAM_SIZE_HINT]: raw.length } }) };
      BR_CACHE.set(file, br);
    }
    res.setHeader("content-encoding", "br");
    res.setHeader("vary", "accept-encoding");
    res.end(br.body);
    return;
  }
  if (textLike && /\bgzip\b/.test(ae)) {
    let gz = GZIP_CACHE.get(file);
    if (!gz || gz.etag !== etag) {
      gz = { etag, body: gzipSync(readBody(), { level: 9 }) };
      GZIP_CACHE.set(file, gz);
    }
    res.setHeader("content-encoding", "gzip");
    res.setHeader("vary", "accept-encoding");
    res.end(gz.body);
    return;
  }
  res.end(readBody());
});

/** 素材 CDN（GitHub Pages）：内容一样的图片、音效、字体转发过去，每 5 分钟比对一次。ASSET_CDN_BASE=off 可关闭。 */
let assetCdn: AssetCdn | null = null, assetCdnError = "";
{
  const base = (process.env.ASSET_CDN_BASE ?? "https://zhangkeyu354-ctrl.github.io/nian").replace(/\/$/, "");
  if (base !== "off") {
    setTimeout(async () => {
      try {
        assetCdn = new AssetCdn(base, assetManifest(resolve(root, "apps/web/public")));
      } catch (e) {
        console.warn("素材指纹计算失败，不使用 CDN", e);
        assetCdnError = "fingerprint: " + String(e).slice(0, 120);
        return;
      }
      await assetCdn.check();
      setInterval(() => void assetCdn?.check(), 5 * 60_000).unref();
    }, 2000).unref();
  }
}
const GZIP_CACHE = new Map<string, { etag: string; body: Buffer }>();
const BR_CACHE = new Map<string, { etag: string; body: Buffer }>();
// 2026-11-28：开启 WebSocket 压缩（Render 流量里 WebSocket 占约 70%，快照是重复度很高的 JSON，压缩后通常只剩 1/5～1/10）。
import { camelParty } from "./party-adapters/camel.ts";
import { attachCamel } from "./camel.ts";
const io = new Server(http, {
  cors: { origin: true }, perMessageDeflate: { threshold: 512 }, httpCompression: { threshold: 512 },
  // Apply supplier-origin policy to new transports, not merely to account attribution.
  // Primary-only installs continue accepting their existing guest LAN/native clients.
  allowRequest(req, done) {
    done(null, (!entry.enabled && !entry.claimed(req)) || entry.originOK(req, true));
  },
});
// 统一拦截真正的新建房请求，先于普通桌、派对和独立游戏注册。
installRoomAdmission(io, socket => {
  const d = deviceFromCookie(socket.handshake.headers.cookie, tokyoDay());
  // 不读客户端自报的IP；从既有的可信入口策略取地址。游客Cookie缺失时退回连接来源。
  return d?.id ?? entry.clientIP(socket.request);
}, createRoomAdmission({ sample: () => sampleRoomResources(resolve(DATA, "..")) }));
const camelStore = attachCamel(io, resolve(process.env.CU_DATA_DIR ?? join(DATA, "../camel2014")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
io.of('/').setMaxListeners(32);
const cleverStore = attachClever(io, resolve(process.env.CLEVER_DATA_DIR ?? join(DATA, '../clever-rooms')), MAX_ROOMS, ROOM_IDLE_MS, code => partyOwnsRoom(io, "clever", code));
// 流量统计：每个发出去的实时消息按事件名记字节数（压缩前）
io.engine.on("connection", (raw: { on: (ev: string, f: (p: { type: string; data?: unknown }) => void) => void }) => {
  raw.on("packetCreate", (p) => {
    if (p.type !== "message") return;
    const d = p.data;
    let size = 0, name = "其他";
    if (typeof d === "string") {
      size = Buffer.byteLength(d);
      const m = /^\d+(?:\/[^,]*,)?\d*\["([^"]{1,40})"/.exec(d);
      if (m) name = m[1];
    } else if (d && typeof (d as Buffer).length === "number") { size = (d as Buffer).length; name = "二进制附件"; }
    const t = (TRAFFIC.ws[name] ??= [0, 0]); t[0] += size; t[1]++;
  });
});
// 记录每个房间最后一次有人操作的时间（任何游戏事件都算），给健康检查判断「挂着没人玩」
const lastActive = new Map<string, number>();
/** 新口径专用：只接本游戏事件，不让派对/语音或其他牌桌的消息续时。 */
const lastTableActivity = new Map<string, number>();
// /site：每个页面都连的提示频道（网站要重启时推送），不参与游戏
/** 站长发的维护广播（只存在内存里，服务器重启就没了，正好：更新完自然消失） */
let siteBroadcast: SiteBroadcast | null = null;
/** 每条连接是哪台设备 */
const deviceOf = new Map<string, Device>();
// Once a connection was authenticated it cannot silently become a guest on revocation.
const accountBound = new Set<string>();
// Cache the route decision while the initial HTTP transport socket is live.
const authenticatedRoutes = new WeakSet<object>();
function accountFromSocket(socket: { handshake: { headers: { cookie?: string } } }) {
  if (!accounts || !authenticatedRoutes.has(socket)) return null;
  return accounts.sessionAccount(socket.handshake.headers.cookie);
}
/** 全站在线：设备 → 有几条连接（提示频道和游戏连接都看，有的网络只通其中一种）；关掉页面或切到后台断线的，记下离开时刻 */
const siteNow = new Map<string, number>();
const siteLeft = new Map<string, number>();
/** 坐在开了局的牌桌上的设备，每 2 秒更新 */
let atTables = new Set<string>();
/** 每桌按设备计一次；独立实时口径，不写入旧的每日统计。 */
let activeTableDevices = 0;
const siteRecent = () => {
  const since = Date.now() - 5 * 60_000;
  for (const [id, at] of siteLeft) if (at < since) siteLeft.delete(id);
  return siteNow.size + siteLeft.size;
};
const noteDevice = (sock: Socket) => {
  const d = deviceFromCookie(sock.handshake.headers.cookie, tokyoDay()) ?? stranger(sock.handshake.headers, entry.clientIP(sock.request));
  deviceOf.set(sock.id, d);
  try {if(entry.originOK(sock.request, true))authenticatedRoutes.add(sock); if(accountFromSocket(sock))accountBound.add(sock.id);}catch{/* guest play continues */}
  siteNow.set(d.id, (siteNow.get(d.id) ?? 0) + 1);
  siteLeft.delete(d.id);
  stats.live(siteNow.size, 0);
  sock.on("disconnect", () => {
    deviceOf.delete(sock.id);accountBound.delete(sock.id);
    const left = (siteNow.get(d.id) ?? 1) - 1;
    if (left > 0) siteNow.set(d.id, left);
    else { siteNow.delete(d.id); siteLeft.set(d.id, Date.now()); }
  });
};
io.of("/site").on("connection", (sock) => {
  noteDevice(sock);
  if (siteBroadcast && siteBroadcast.until <= Date.now()) siteBroadcast = null;
  sock.emit("broadcast", siteBroadcast); // 也同步空状态：重连期间已撤回的广播不能重新出现。
});
io.on("connection", (socket) => {
  noteDevice(socket);
  // 只算真正的游戏操作；进房/重连/认领座位/心跳不算（手机切后台再回来会自动重连，不能当成「在玩」）
  socket.onAny((event: string, body?: unknown) => {
    if (/(^|:)(join|claim|create|ping|update)$/.test(event)) return;
    const now = Date.now();
    // Witch Town authenticates via an internal binding map, not Socket.IO room membership.
    if (isTableActivityEvent("wt", event, body)) {
      const code = wtStore?.statsBindingCode(socket.id);
      if (code) lastTableActivity.set("wt:" + code, now);
    }
    for (const r of socket.rooms) if (r !== socket.id) {
      lastActive.set(r, now);
      if (isTableActivityEvent(gameCodeOfRoom(r), event, body)) {
        const { key, code, room } = roomOfTable(r);
        // Exclude known spectators even as activity sources. The new round's
        // lineup may not exist yet at START, so validate only the binding here.
        if (eligibleTableConnection(key, code, room, socket.data, false)) lastTableActivity.set(r, now);
      }
    }
  });
});
// 聪明绝顶用自己的 /clever 频道，在线人数和操作时间按同样口径记
io.of("/clever").on("connection", (socket) => {
  noteDevice(socket);
  socket.onAny((event: string, msg?: { op?: unknown }) => {
    if (!["start", "play", "next", "reroll", "return"].includes(String(msg?.op))) return;
    for (const r of socket.rooms) if (r !== socket.id) {
      lastActive.set(r, Date.now());
      if (gameCodeOfRoom(r) === "clever" && isTableActivityEvent("clever", event, msg)) lastTableActivity.set(r, Date.now());
    }
  });
});
// Each enabled game installs one connection/disconnect handler. Keep a finite
// budget above the current multi-game count instead of disabling leak warnings.
const GAME_LISTENER_LIMIT = 100;
io.of("/").setMaxListeners(GAME_LISTENER_LIMIT);
io.on("connection", (socket) => socket.setMaxListeners(GAME_LISTENER_LIMIT));
/** 女巫镇：M5 手机界面完成，默认开启（WT_DISABLE=1 可关闭）。张数为候选59，房间内已提示待核实。 */
const wtStore = process.env.WT_DISABLE !== "1"
  ? attachWitchTown(
      io,
      resolve(process.env.WT_DATA_DIR ?? join(DATA, "../wt-rooms")),
      { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowCandidateCounts: process.env.WT_ALLOW_CANDIDATE_COUNTS !== "0" },
    )
  : null;
const dpStore = attachDrawingParty(io, resolve(process.env.DP_DATA_DIR ?? join(DATA, "../dp-rooms")), MAX_ROOMS);
const llStore = attachLoveLetter(io, resolve(process.env.LL_DATA_DIR ?? join(DATA, "../ll-rooms")), {maxRooms: MAX_ROOMS,idleMs: ROOM_IDLE_MS});
const scoutStore = attachScout(io, resolve(process.env.SCOUT_DATA_DIR ?? join(DATA, "../scout-rooms")), {maxRooms: MAX_ROOMS,idleMs: ROOM_IDLE_MS});
const rtStore = attachRichTown(io, resolve(process.env.RT_DATA_DIR ?? join(DATA, "../rt-rooms")), {maxRooms: MAX_ROOMS,idleMs: ROOM_IDLE_MS});
const diStore = attachDrawingImpostor(io, resolve(process.env.DI_DATA_DIR ?? join(DATA, "../di-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
/** 第二款游戏：魔法运动员（独立房间与存档，事件名带 ma: 前缀） */
const dmStore = attachDyingMessage(
  io,
  resolve(process.env.DM_DATA_DIR ?? join(DATA, "../dm-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const taStore = attachMenace(
  io,
  resolve(process.env.TA_DATA_DIR ?? join(DATA, "../ta-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const csStore = attachCrimeScene(
  io,
  resolve(process.env.CS_DATA_DIR ?? join(DATA, "../cs-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const nmStore = attachSixNimmt(
  io,
  resolve(process.env.NM_DATA_DIR ?? join(DATA, "../nm-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const ltStore = attachLiarsTavern(
  io,
  resolve(process.env.LT_DATA_DIR ?? join(DATA, "../lt-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const wmStore = attachWordMahjong(
  io,
  resolve(process.env.WM_DATA_DIR ?? join(DATA, "../wm-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const cbStore = attachCabo(
  io,
  resolve(process.env.CB_DATA_DIR ?? join(DATA, "../cb-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const gmStore = attachSplendor(
  io,
  resolve(process.env.GM_DATA_DIR ?? join(DATA, "../gm-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const sdStore = attachSplendorDuel(
  io,
  resolve(process.env.SD_DATA_DIR ?? join(DATA, "../sd-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const czStore = attachCz(
  io,
  resolve(process.env.CZ_DATA_DIR ?? join(DATA, "../cz-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const lcStore = attachLaCuenta(
  io,
  resolve(process.env.LC_DATA_DIR ?? join(DATA, "../lc-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const unStore = attachUno(
  io,
  resolve(process.env.UN_DATA_DIR ?? join(DATA, "../un-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const kbStore = attachKariba(
  io,
  resolve(process.env.KB_DATA_DIR ?? join(DATA, "../kb-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const baStore = attachBlackA510K(
  io,
  resolve(process.env.BA_DATA_DIR ?? join(DATA, "../ba-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const bfStore = attachBossFighters(
  io,
  resolve(process.env.BF_DATA_DIR ?? join(DATA, "../bf-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);
const crStore = attachCr(io, resolve(process.env.CR_DATA_DIR ?? join(DATA, "../cr-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const ghStore = attachGh(io, resolve(process.env.GH_DATA_DIR ?? join(DATA, "../gh-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const miStore = attachMi(io, resolve(process.env.MI_DATA_DIR ?? join(DATA, "../mi-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const ldStore = attachLd(io, resolve(process.env.LD_DATA_DIR ?? join(DATA, "../ld-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const pqStore = attachPq(io, resolve(process.env.PQ_DATA_DIR ?? join(DATA, "../pq-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const wlStore = attachWl(io, resolve(process.env.WL_DATA_DIR ?? join(DATA, "../wl-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
io.of("/deep-sea").on("connection", socket => noteDevice(socket));
const dsStore = attachDeepSea(io, MAX_ROOMS, ROOM_IDLE_MS, resolve(process.env.DS_DATA_DIR ?? join(DATA, "../deep-sea-rooms")), name => {
  lastActive.set(name, Date.now());
  lastTableActivity.set(name, Date.now());
});
const bbStore = attachBb(io, resolve(process.env.BB_DATA_DIR ?? join(DATA, "../bb-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const skyStore = attachSky(io, resolve(process.env.SKY_DATA_DIR ?? join(DATA, "../sky-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const edStore = attachEd(io, resolve(process.env.ED_DATA_DIR ?? join(DATA, "../ed-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const mbStore = attachMb(io, resolve(process.env.MB_DATA_DIR ?? join(DATA, "../mb-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const gdStore = attachGd(io, resolve(process.env.GD_DATA_DIR ?? join(DATA, "../gd-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const ctStore = attachCt(io, resolve(process.env.CT_DATA_DIR ?? join(DATA, "../ct-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const tgStore = attachTg(io, resolve(process.env.TG_DATA_DIR ?? join(DATA, "../tg-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const mtStore = attachMt(io, resolve(process.env.MT_DATA_DIR ?? join(DATA, "../mt-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const dyStore = attachDy(io, resolve(process.env.DY_DATA_DIR ?? join(DATA, "../dy-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const fnStore = attachFn(io, resolve(process.env.FN_DATA_DIR ?? join(DATA, "../fn-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const roseStore = attachRose(io, join(DATA, "../rose-rooms"), MAX_ROOMS);
const hgStore = attachHg(io, resolve(process.env.HG_DATA_DIR ?? join(DATA, "../hg-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const mqStore = attachMq(io, resolve(process.env.MQ_DATA_DIR ?? join(DATA, "../mq-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const fcStore = attachFc(io, resolve(process.env.FC_DATA_DIR ?? join(DATA, "../fc-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const bwStore = attachBw(io, resolve(process.env.BW_DATA_DIR ?? join(DATA, "../bw-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const mzStore = attachMz(io, resolve(process.env.MZ_DATA_DIR ?? join(DATA, "../mz-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const wftStore = attachWft(io, resolve(process.env.WFT_DATA_DIR ?? join(DATA, "../wft-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const moaStore = attachMoa(io, resolve(process.env.MOA_DATA_DIR ?? join(DATA, "../moa-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const gcStore = attachGc(io, resolve(process.env.GC_DATA_DIR ?? join(DATA, "../gc-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const ttStore = attachTt(io, resolve(process.env.TT_DATA_DIR ?? join(DATA, "../tt-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const lvStore = attachLv(io, resolve(process.env.LV_DATA_DIR ?? join(DATA, "../lv-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const abStore = attachAbraca(io, what, resolve(process.env.AB_DATA_DIR ?? join(DATA, "../ab-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const awStore = attachAbraca(io, who, resolve(process.env.AW_DATA_DIR ?? join(DATA, "../aw-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const agStore = attachAg(io, resolve(process.env.AG_DATA_DIR ?? join(DATA, "../ag-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const ucStore = attachUc(io, resolve(process.env.UC_DATA_DIR ?? join(DATA, "../uc-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const weStore = attachWe(io, resolve(process.env.WE_DATA_DIR ?? join(DATA, "../we-rooms")), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
const jxStore = attachJinxO(
  io,
  resolve(process.env.JX_DATA_DIR ?? join(DATA, "../jx-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.JX_ALLOW_FIXED_SEED === "1" },
);
const twStore = attachTwins(
  io,
  resolve(process.env.TW_DATA_DIR ?? join(DATA, "../tw-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.TW_ALLOW_FIXED_SEED === "1" },
);
const avalonDir=resolve(process.env.AVALON_DATA_DIR ?? join(DATA,"../avalon-rooms"));
const questDir=resolve(process.env.QUEST_DATA_DIR ?? join(DATA,"../quest-rooms"));
const avalonStore=attachArthur(avalonRules,io,avalonDir,{maxRooms:MAX_ROOMS,idleMs:ROOM_IDLE_MS});
const questStore=attachArthur(questRules,io,questDir,{maxRooms:MAX_ROOMS,idleMs:ROOM_IDLE_MS});
const dcStore = attachDecrypto(
  io,
  resolve(process.env.DC_DATA_DIR ?? join(DATA, "../dc-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.DC_ALLOW_FIXED_SEED === "1" },
);
const scStore = attachSoClover(
  io,
  resolve(process.env.SC_DATA_DIR ?? join(DATA, "../sc-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.SC_ALLOW_FIXED_SEED === "1" },
);
const wwStore = attachWitsWagers(
  io,
  resolve(process.env.WW_DATA_DIR ?? join(DATA, "../ww-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.WW_ALLOW_FIXED_SEED === "1" },
);
const mdStore = attachMiaoDian(
  io,
  resolve(process.env.MD_DATA_DIR ?? join(DATA, "../md-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.MD_ALLOW_FIXED_SEED === "1" },
);
const hwStore = attachHuaWuYu(
  io,
  resolve(process.env.HW_DATA_DIR ?? join(DATA, "../hw-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.HW_ALLOW_FIXED_SEED === "1" },
);
const ndStore = attachNaodongScale(
  io,
  resolve(process.env.ND_DATA_DIR ?? join(DATA, "../nd-rooms")),
  {
    maxRooms: MAX_ROOMS,
    idleMs: ROOM_IDLE_MS,
    allowFixedSeed: process.env.ND_ALLOW_FIXED_SEED === "1",
  },
);
const rkStore = attachRummikub(
  io,
  resolve(process.env.RK_DATA_DIR ?? join(DATA, '../rk-rooms')),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.RK_ALLOW_FIXED_SEED === '1' },
);
const ssStore = attachSodaSmugglers(
  io,
  resolve(process.env.SS_DATA_DIR ?? join(DATA, "../ss-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.SS_ALLOW_FIXED_SEED === "1" },
);
const duStore = attachDnup(
  io,
  resolve(process.env.DU_DATA_DIR ?? join(DATA, "../du-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.DU_ALLOW_FIXED_SEED === "1" },
);
const tcStore = attachTucano(
  io,
  resolve(process.env.TC_DATA_DIR ?? join(DATA, "../tc-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.TC_ALLOW_FIXED_SEED === "1" },
);
const hmStore = attachHarmonies(
  io,
  resolve(process.env.HM_DATA_DIR ?? join(DATA, "../hm-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.HM_ALLOW_FIXED_SEED === "1" },
);
const azStore = attachAzul(
  io,
  resolve(process.env.AZ_DATA_DIR ?? join(DATA, "../az-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.AZ_ALLOW_FIXED_SEED === "1" },
);
const spStore = attachSpots(
  io,
  resolve(process.env.SP_DATA_DIR ?? join(DATA, "../sp-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.SP_ALLOW_FIXED_SEED === "1" },
);
const ddStore = attachDoodleDash(
  io,
  resolve(process.env.DD_DATA_DIR ?? join(DATA, "../dd-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.DD_ALLOW_FIXED_SEED === "1" },
);
const psStore = attachPresages(
  io,
  resolve(process.env.PS_DATA_DIR ?? join(DATA, "../ps-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.PS_ALLOW_FIXED_SEED === "1" },
);
const skStore = attachSkullKing(
  io,
  resolve(process.env.SK_DATA_DIR ?? join(DATA, "../sk-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.SK_ALLOW_FIXED_SEED === "1" },
);
const nnStore = attachNightNinja(
  io,
  resolve(process.env.NN_DATA_DIR ?? join(DATA, "../nn-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.NN_ALLOW_FIXED_SEED === "1" },
);
const belongsToParty = (game: string, code: string) => [...partyStore.rooms.values()].some(
  room => room.status.type === "IN_GAME" && room.status.game === game && room.status.code === code,
);
const isPartySeat = (game: string, code: string, playerId: string, token: string) => [...partyStore.rooms.values()].some(
  room => room.members.some(({ activeSeat }) => activeSeat?.game === game && activeSeat.code === code && activeSeat.playerId === playerId && activeSeat.token === token),
);
const flStore = attachFlip7(
  io,
  resolve(process.env.FL_DATA_DIR ?? join(DATA, "../fl-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.FL_ALLOW_FIXED_SEED === "1" },
);
const fvStore = attachFlip7V(
  io,
  resolve(process.env.FV_DATA_DIR ?? join(DATA, "../fv-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.FV_ALLOW_FIXED_SEED === "1" },
);
const hdStore = attachCriminalDance(
  io,
  resolve(process.env.HD_DATA_DIR ?? join(DATA, "../hd-rooms")),
  {
    maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, allowFixedSeed: process.env.HD_ALLOW_FIXED_SEED === "1",
    belongsToParty: code => belongsToParty("hd", code),
    isPartySeat: (code, id, token) => isPartySeat("hd", code, id, token),
  },
);
const maStore = attachMagicalAthlete(
  io,
  resolve(process.env.MA_DATA_DIR ?? join(DATA, "../ma-rooms")),
  {
    maxRooms: MAX_ROOMS,
    idleMs: ROOM_IDLE_MS,
    belongsToParty: code => belongsToParty("ma", code),
    isPartySeat: (code, id, token) => isPartySeat("ma", code, id, token),
  },
);

/** 第三款游戏：行动代号（独立房间与存档，事件名带 cn: 前缀） */
const cnStore = attachCodenames(
  io,
  resolve(process.env.CN_DATA_DIR ?? join(DATA, "../cn-rooms")),
  {
    maxRooms: MAX_ROOMS,
    idleMs: ROOM_IDLE_MS,
    belongsToParty: code => belongsToParty("cn", code),
    isPartySeat: (code, id, token) => isPartySeat("cn", code, id, token),
  },
);

/** 第五款游戏：眼疾手快（独立房间与存档，事件名带 rr: 前缀） */
const rrStore = attachReflexRace(
  io,
  resolve(process.env.RR_DATA_DIR ?? join(DATA, "../rr-rooms")),
  { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS },
);

const xbStore = attachXiabaiwang(io, resolve(process.env.XB_DATA_DIR ?? join(DATA, '../xb-rooms')), {maxRooms:MAX_ROOMS,idleMs:ROOM_IDLE_MS});
const itbStore = attachImTheBoss(io, resolve(process.env.ITB_DATA_DIR ?? join(DATA, '../itb-rooms')), { maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS });
function ekParent(child: string): string | undefined {
  for (const [code, room] of partyStore.rooms) {
    const status = room.status;
    if (room.members.length && status.type === "IN_GAME" && status.game === "ek" && status.code === child) return code;
  }
}
const ekStore = attachEkPreview(
  io, resolve(process.env.EK_DATA_DIR ?? join(DATA, "../ek-rooms")), {
    maxRooms: MAX_ROOMS,
    idleMs: ROOM_IDLE_MS,
    parentFor: ekParent,
  },
);
loadPkmPrivateFan(HOST, !!PUBLIC_URL);
const pkmStore = attachPkm(io, resolve(process.env.PKM_DATA_DIR ?? join(DATA, "../pkm-rooms")), {
  maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS,
}, pkmEngine);
function caParent(child: string): string | undefined {
  for (const r of partyStore.rooms.values()) {
    if (r.members.length && r.status.type === "IN_GAME" && r.status.game === "ca" && r.status.code === child) return r.code;
  }
}
// Only source-checked catalogs are wired here; attachCascadia rejects invalid manifests.
const caStore = attachCascadia(io, resolve(process.env.CA_DATA_DIR ?? join(DATA, "../ca-rooms")), {
  maxRooms: MAX_ROOMS, idleMs: ROOM_IDLE_MS, parentFor: caParent,
  allowExpansionWildlife: true,
}, BASE_CATALOG, LANDMARK_EXPANSION_CATALOG);
const partyStore = attachParty(io, resolve(join(DATA, "../party-rooms")), [
  camelParty(camelStore),
  caParty(caStore),
  ekParty(ekStore),
  pkmParty(pkmStore),
  drawingImpostorParty(diStore),
  llStore.adapter,
  scoutStore.adapter,
  rtStore.adapter,
  doodleDashParty(ddStore.rooms, resolve(process.env.DD_DATA_DIR ?? join(DATA, "../dd-rooms")), ddStore.broadcast),
  twinsParty(twStore.rooms, resolve(process.env.TW_DATA_DIR ?? join(DATA, "../tw-rooms"))),
  dnupParty(duStore.rooms, resolve(process.env.DU_DATA_DIR ?? join(DATA, "../du-rooms"))),
  presagesParty(psStore.rooms, resolve(process.env.PS_DATA_DIR ?? join(DATA, "../ps-rooms"))),
  tucanoParty(tcStore.rooms, resolve(process.env.TC_DATA_DIR ?? join(DATA, "../tc-rooms"))),
  harmoniesParty(hmStore.rooms, resolve(process.env.HM_DATA_DIR ?? join(DATA, "../hm-rooms"))),
  azulParty(azStore.rooms, resolve(process.env.AZ_DATA_DIR ?? join(DATA, "../az-rooms"))),
  spotsParty(spStore.rooms, resolve(process.env.SP_DATA_DIR ?? join(DATA, "../sp-rooms"))),
  nightNinjaParty(nnStore.rooms, resolve(process.env.NN_DATA_DIR ?? join(DATA, "../nn-rooms"))),
  criminalDanceParty(hdStore.rooms, resolve(process.env.HD_DATA_DIR ?? join(DATA, "../hd-rooms"))),
  flip7Party(flStore.rooms, resolve(process.env.FL_DATA_DIR ?? join(DATA, "../fl-rooms")), flStore.broadcast),
  flip7VParty(fvStore.rooms, resolve(process.env.FV_DATA_DIR ?? join(DATA, "../fv-rooms")), fvStore.broadcast),
  skullKingParty(skStore.rooms, resolve(process.env.SK_DATA_DIR ?? join(DATA, "../sk-rooms"))),
  imTheBossParty(itbStore),
  coffeeParty(crStore),
  grandHotelParty(ghStore),
  miamsParty(miStore),
  goodCopParty(gcStore),
  petiquetteParty(pqStore),
  takeTimeParty(ttStore),
  woodlandParty(wlStore),
  bombBustersParty(bbStore),
  eternalDecksParty(edStore),
  skyTeamParty(skyStore),
  deepSeaParty(dsStore),
  theGangParty(tgStore),
  mindbugParty(mbStore),
  guandanParty(gdStore),
  catanParty(ctStore),
  muffinParty(mtStore),
  collectParty(dyStore),
  cubirdsParty(fnStore),
  halliGalliParty(hgStore),
  notAHatParty(mzStore),
  modernArtParty(moaStore),
  wanderingTowersParty(wftStore),
  mascaradeParty(mqStore),
  millionsParty(bwStore),
  firstContactParty(fcStore),
  cleverParty(cleverStore),
  lasVegasParty(lvStore),
  landmarksParty(ldStore),
  abracaWhatParty(abStore),
  abracaWhoParty(awStore),
  agricolaParty(agStore),
  undercoverParty(ucStore),
  werewordsParty(weStore),
  jinxOParty(jxStore.rooms, resolve(process.env.JX_DATA_DIR ?? join(DATA, "../jx-rooms"))),
  miaoDianParty(mdStore.rooms, resolve(process.env.MD_DATA_DIR ?? join(DATA, "../md-rooms"))),
  huaWuYuParty(hwStore.rooms, resolve(process.env.HW_DATA_DIR ?? join(DATA, "../hw-rooms"))),
  witsWagersParty(wwStore.rooms, resolve(process.env.WW_DATA_DIR ?? join(DATA, "../ww-rooms")), wwStore.broadcast),
  naodongParty(ndStore.rooms, resolve(process.env.ND_DATA_DIR ?? join(DATA, "../nd-rooms"))),
  rummikubParty(rkStore.rooms, resolve(process.env.RK_DATA_DIR ?? join(DATA, "../rk-rooms"))),
  sodaParty(ssStore.rooms, resolve(process.env.SS_DATA_DIR ?? join(DATA, "../ss-rooms"))),
  magicalAthleteParty(maStore),
  codenamesParty(cnStore),
  reflexRaceParty(rrStore),
  karibaParty(kbStore),
  sixNimmtParty(nmStore),
  liarsTavernParty(ltStore),
  wordMahjongParty(wmStore),
  caboParty(cbStore),
  splendorParty(gmStore),
  splendorDuelParty(sdStore),
  czParty(czStore),
  laCuentaParty(lcStore),
  unoParty(unStore),
  bossFightersParty(bfStore),
  menaceParty(taStore),
  roseStore.party,
  dyingMessageParty(dmStore.rooms, resolve(process.env.DM_DATA_DIR ?? join(DATA, "../dm-rooms"))),
  blackAParty(baStore.rooms, resolve(process.env.BA_DATA_DIR ?? join(DATA, "../ba-rooms"))),
  crimeSceneParty(csStore),
  drawingParty("tp", dpStore.rooms, resolve(process.env.DP_DATA_DIR ?? join(DATA, "../dp-rooms"))),
  drawingParty("fa", dpStore.rooms, resolve(process.env.DP_DATA_DIR ?? join(DATA, "../dp-rooms"))),
  xiabaiwangParty(xbStore.rooms, resolve(process.env.XB_DATA_DIR ?? join(DATA, "../xb-rooms"))),
  dbdParty(store, DATA),
  avalonParty(avalonStore,avalonDir),
  questParty(questStore,questDir),
  decryptoParty(dcStore.rooms, resolve(process.env.DC_DATA_DIR ?? join(DATA, "../dc-rooms"))),
  soCloverParty(scStore.rooms, resolve(process.env.SC_DATA_DIR ?? join(DATA, "../sc-rooms"))),
  ...(wtStore ? [witchTownParty(wtStore)] : []),
]);
ekStore.restore();
caStore.restore();
attachVoice(io, partyStore);
void iceServers(); // 开机就备好中转凭证，第一个进语音的人不用等

const dbdBotTimers = new Map<string, ReturnType<typeof setTimeout>>();
function scheduleDbdBot(room: Room) {
  const previous = dbdBotTimers.get(room.code);
  if (previous) clearTimeout(previous);
  dbdBotTimers.delete(room.code);
  if (![...room.connections.values()].some(count => count > 0) || !room.hasBotWork()) return;
  const version = room.file.commands.length;
  const stage = room.file.stage;
  // 上一步掷了骰：等大家看完骰子落定和结果再走，不然画面会越积越多
  const timer = setTimeout(() => {
    dbdBotTimers.delete(room.code);
    if (store.rooms.get(room.code) !== room || room.file.stage !== stage ||
        room.file.commands.length !== version || ![...room.connections.values()].some(count => count > 0)) return;
    try {
      if (!room.botStep()) return;
      store.save(room);
      broadcast(room);
    } catch (e) {
      console.warn("黎明杀机人机未能行动", room.code, e instanceof Error ? e.message : e);
    }
  }, (room.justRolled ? 2600 : 1000) + Math.floor(Math.random() * 700));
  timer.unref();
  dbdBotTimers.set(room.code, timer);
}

const dbdReclaims = attachedRoomReclaim<Room>(io, "dbd", code => code, room => store.save(room), {
  host: room => room.file.hostId,
  find: code => store.rooms.get(code),
  isPartySeat: (code, id, token) => isPartySeat("dbd", code, id, token),
  roomKey: "room",
  seatKey: "seatId",
  mirrorToken: (room, id, previous, token) => {
    const seat = room.file.seats.find(item => item.seatId === id && item.token === previous);
    if (seat) seat.token = token;
  },
});
function broadcast(room: Room) {
  dbdReclaims.refresh(room);
  for (const s of io.sockets.adapter.rooms.get(room.code) ?? []) {
    const sock = io.sockets.sockets.get(s);
    if (sock) sock.emit(EVENTS.update, room.snapshot(sock.data.seatId ?? null));
  }
  scheduleDbdBot(room);
}

/** 房间里还有人连着就不清理 */
const busy = (code: string) =>
  (io.sockets.adapter.rooms.get(code)?.size ?? 0) > 0;
setInterval(() => {
  const removed = store.prune(ROOM_IDLE_MS, busy);
  if (removed) console.log(`清理闲置房间 ${removed} 个`);
}, 30 * 60_000).unref();

io.on("connection", (socket) => {
  socket.data.seatId = null as string | null;
  // 简单限流：每个连接 10 秒内最多 120 次请求，超出的直接忽略
  let windowStart = Date.now(),
    count = 0;
  socket.use((_packet, next) => {
    if (_packet[0] === "dp:stroke" || _packet[0] === "di:ink") return next(); // Drawing endpoint has independent limits
    const now = Date.now();
    if (now - windowStart > 10_000) ((windowStart = now), (count = 0));
    if (++count > 120) return next(new Error("RATE_LIMIT"));
    next();
  });
  const leaveSeat = () => {
    const room: Room | undefined = socket.data.room;
    if (room && socket.data.seatId) {
      room.connections.set(
        socket.data.seatId,
        Math.max(0, (room.connections.get(socket.data.seatId) ?? 1) - 1),
      );
      broadcast(room);
    }
  };
  const attach = (room: Room, seatId: string | null) => {
    if (socket.data.room && (socket.data.room !== room || socket.data.seatId !== seatId)) {
      leaveSeat();
      socket.leave(socket.data.room.code);
      socket.data.seatId = null;
    }
    if (seatId && socket.data.seatId !== seatId)
      room.connections.set(seatId, (room.connections.get(seatId) ?? 0) + 1);
    socket.data.room = room;
    socket.data.seatId = seatId;
    socket.join(room.code);
  };

  socket.on(
    EVENTS.create,
    (req: CreateRoomRequest, ack: (a: Ack<{ code: string }>) => void) => {
      try {
        if (store.rooms.size >= MAX_ROOMS) {
          store.prune(ROOM_IDLE_MS, (code) => busy(code));
          if (store.rooms.size >= MAX_ROOMS) throw new Error("TOO_MANY_ROOMS");
        }
        const room = store.create(req, allowFixedSeed);
        ack({ ok: true, code: room.code });
      } catch (e) {
        ack({ ok: false, ...errorText(e) });
      }
    },
  );

  // 加入房间；带上之前保存的 token 即可断线重连回原座位
  socket.on(
    EVENTS.join,
    (
      req: { code: string; token?: string },
      ack: (a: Ack<{ snapshot: RoomSnapshot; replaced?: boolean }>) => void,
    ) => {
      const room = store.rooms.get(String(req?.code ?? "").toUpperCase());
      if (!room) return ack({ ok: false, ...errorText(new Error("NO_ROOM")) });
      const me = room.idByToken(req.token);
      attach(room, me);
      ack({ ok: true, snapshot: room.snapshot(me), replaced: !!req.token && !me });
      broadcast(room);
    },
  );
  socket.on("room:version:dbd", (req: { code?: string }, ack?: (a: { ok: boolean; version?: number; error?: string }) => void) => {
    if (typeof ack !== "function") return;
    const room = store.rooms.get(String(req?.code ?? "").toUpperCase());
    if (!room || socket.data.room !== room) return ack({ ok: false, error: "请重新连接房间" });
    ack({ ok: true, version: room.file.commands.length });
  });

  socket.on(
    EVENTS.claim,
    (
      req: { code: string; seatId?: string; name: string },
      ack: (a: Ack<{ token?: string; pending?: boolean }>) => void,
    ) => {
      const room = store.rooms.get(String(req?.code ?? "").toUpperCase());
      if (!room) return ack({ ok: false, ...errorText(new Error("NO_ROOM")) });
      try {
        const name = cutName(String(req.name ?? ""), 16);
        if (room.file.mode !== "preset") {
          try {
            if (dbdReclaims.forRoom(room).request(name, socket)) return ack({ ok: true, pending: true });
          } catch (error) {
            return ack({ ok: false, error: error instanceof Error ? error.message : "不能认领座位" });
          }
        }
        const token = room.claim(req.seatId, name);
        store.save(room);
        attach(room, room.idByToken(token));
        ack({ ok: true, token });
        broadcast(room);
      } catch (e) {
        ack({ ok: false, ...errorText(e) });
      }
    },
  );

  socket.on("seat:reclaim-decide:dbd", (req: { code?: string; id?: string; allow?: boolean }, ack?: (a: { ok: boolean }) => void) => {
    const room = store.rooms.get(String(req?.code ?? "").toUpperCase());
    const ok = !!room && typeof req.id === "string" && typeof req.allow === "boolean" && dbdReclaims.decide(room, req.id, socket, req.allow);
    if (ok && room) broadcast(room);
    ack?.({ ok });
  });
  socket.on("room:dissolve:dbd", (req: { code?: string }, ack?: (a: Ack) => void) => {
    if (typeof ack !== "function") return;
    const room = store.rooms.get(String(req?.code ?? "").toUpperCase());
    if (!room) return ack({ ok: false, ...errorText(new Error("NO_ROOM")) });
    if (socket.data.room !== room || !room.file.hostId || socket.data.seatId !== room.file.hostId) return ack({ ok: false, error: "只有房主可以解散房间" });
    if (belongsToParty("dbd", room.code)) return ack({ ok: false, error: "请先回到房间" });
    try {
      rmSync(join(DATA, room.code + ".json"), { force: true });
      store.rooms.delete(room.code);
      store.touched.delete(room.code);
      clearTimeout(dbdBotTimers.get(room.code));
      dbdBotTimers.delete(room.code);
      dbdReclaims.detachDissolvedRoom(room, "room:dissolved:dbd");
      ack({ ok: true });
    } catch (error) { ack({ ok: false, ...errorText(error) }); }
  });

  // 房间内（对局开始前）的操作：选阵营、报名控两名、改人数、开始、选角色
  socket.on(EVENTS.lobby, (req: LobbyRequest, ack: (a: Ack) => void) => {
    const room = store.rooms.get(String(req?.code ?? "").toUpperCase());
    if (!room) return ack({ ok: false, ...errorText(new Error("NO_ROOM")) });
    try {
      room.lobby(req.token, req.action);
      store.save(room);
      ack({ ok: true });
      broadcast(room);
    } catch (e) {
      ack({ ok: false, ...errorText(e) });
    }
  });
  socket.on(EVENTS.command, (req: CommandRequest, ack: (a: Ack) => void) => {
    const room = store.rooms.get(String(req?.code ?? "").toUpperCase());
    if (!room) return ack({ ok: false, ...errorText(new Error("NO_ROOM")) });
    try {
      room.apply(req.token, req.version, req.command);
      store.save(room);
      ack({ ok: true });
      broadcast(room);
    } catch (e) {
      ack({ ok: false, ...errorText(e) });
    }
  });

  socket.on("disconnect", leaveSeat);
});

http.listen(PORT, HOST, async () => {
  const urls = lanAddresses().map((ip) => `http://${ip}:${PORT}/`);
  console.log(
    "\n  桌游合集（黎明杀机 · 魔法运动员 · 行动代号 · 请留遗言 · 眼疾手快）· 联机服务器已启动（版本 " +
      VERSION +
      "）",
  );
  console.log(`  本机打开：http://localhost:${PORT}/`);
  if (PUBLIC_URL) {
    console.log(`\n  ★ 外网链接（手机流量、外地朋友都能打开）：${PUBLIC_URL}/`);
    console.log(
      "\n" +
        (await QRCode.toString(PUBLIC_URL + "/", {
          type: "terminal",
          small: true,
        })),
    );
  } else {
    for (const u of urls) console.log(`  同一 Wi-Fi 的手机打开：${u}`);
    if (urls[0])
      console.log(
        "\n" +
          (await QRCode.toString(urls[0], { type: "terminal", small: true })),
      );
  }
  if (allowFixedSeed) console.log("  [测试模式] 允许固定种子");
  console.log("  关闭此窗口即停止服务器。\n");
  // 自己叫醒自己：Render 免费版 15 分钟没有外部访问就休眠。
  // GitHub 定时任务经常不准时，所以服务器每 9 分钟从外网地址访问自己一次（只在 Render 上开启）。
  if (process.env.RENDER_EXTERNAL_URL && process.env.SELF_PING !== "0") {
    const ping = () =>
      fetch(process.env.RENDER_EXTERNAL_URL!.replace(/\/+$/, "") + "/api/health", { signal: AbortSignal.timeout(20_000) })
        .then((r) => r.status !== 200 && console.warn("self-ping HTTP " + r.status))
        .catch((e) => console.warn("self-ping 失败", String(e)));
    setInterval(ping, 9 * 60_000).unref();
  }
});

const STARTED_AT = Date.now();
/** Socket.IO 房间名 → 游戏代号；每个连接自带的私有房间返回 null */
/** 所有有人连着的牌桌；聪明绝顶用自己的 /clever 频道，要一起数 */
const tableRooms = () => [...io.sockets.adapter.rooms, ...io.of("/clever").adapter.rooms, ...io.of("/deep-sea").adapter.rooms];
const gameCodeOf = (name: string) => (io.sockets.sockets.has(name) ? null : gameCodeOfRoom(name));
function livePlaying() {
  const out: Array<{ game: string; players: number; idleMinutes: number }> = [];
  const now = Date.now();
  for (const [name, members] of tableRooms()) {
    const code = gameCodeOf(name);
    if (!code) continue;
    // 服务器重启后还没人操作过的房间，从重启时刻算起
    const idleMinutes = Math.floor((now - (lastActive.get(name) ?? STARTED_AT)) / 60000);
    out.push({ game: GAME_NAMES[code] ?? code, players: members.size, idleMinutes });
  }
  return out.sort((a, b) => b.players - a.players);
}
/**
 * 实时人数（2026-12-18 改为去重）：同一个连接同时在派对房、语音和游戏房里，只算 1 次。
 * people：在任意游戏/派对房里的连接数；active：其中 30 分钟内所在房间有人操作过的。
 */
function liveCounts() {
  const now = Date.now();
  const all = new Set<string>(), active = new Set<string>();
  for (const [name, members] of tableRooms()) {
    if (!gameCodeOf(name)) continue;
    const fresh = now - (lastActive.get(name) ?? STARTED_AT) < 30 * 60_000;
    for (const id of members) { all.add(id); if (fresh) active.add(id); }
  }
  return { people: all.size, active: active.size };
}
/** 全部游戏的房间，按代号（新游戏上线时在这里加一项） */
function allStores() {
  return {
    ds: dsStore, camel: camelStore, dbd: store, ma: maStore, cn: cnStore, dm: dmStore, rk: rkStore, ss: ssStore, du: duStore, tc: tcStore, hm: hmStore, az: azStore, sp: spStore, dd: ddStore,
    ps: psStore, sk: skStore, nn: nnStore, hd: hdStore, fl: flStore, fv: fvStore, rr: rrStore, xb: xbStore, dp: dpStore, ll: llStore, ek: ekStore,
    pkm: pkmStore, scout: scoutStore, rt: rtStore, di: diStore, nd: ndStore, cr: crStore, gh: ghStore, mi: miStore, gc: gcStore, tt: ttStore, wl: wlStore, bb: bbStore, ed: edStore, sky: skyStore, tg: tgStore, mb: mbStore, gd: gdStore, ct: ctStore, mt: mtStore, dy: dyStore, fn: fnStore, hg: hgStore, mz: mzStore, moa: moaStore, wft: wftStore, mq: mqStore, bw: bwStore, fc: fcStore, clever: cleverStore, pq: pqStore, lv: lvStore, ld: ldStore, ab: abStore, aw: awStore, ag: agStore, uc: ucStore, we: weStore, jx: jxStore, tw: twStore, avalon:avalonStore,quest:questStore,dc: dcStore,
    sc: scStore, md: mdStore, hw: hwStore, ww: wwStore, kb: kbStore, nm: nmStore, lt: ltStore, wm: wmStore, cb: cbStore, gm: gmStore,
    ca: caStore, sd: sdStore, cz: czStore, un: unStore, lc: lcStore, ba: baStore, bf: bfStore, ta: taStore, rose: roseStore, cs: csStore, itb: itbStore, wt: wtStore, party: partyStore,
  };
}
/** 每款游戏的房间号对照；有的模块直接就是房间表，有的放在 rooms 里 */
function roomMaps() {
  return Object.fromEntries(Object.entries(allStores()).map(([game, s]) => {
    const store = s as { rooms?: { has(code: string): boolean }; has?(code: string): boolean } | undefined;
    if (game === "rose") return [game, roseStore];
    return [game, store?.rooms ?? (typeof store?.has === "function" ? store as { has(code: string): boolean } : undefined)];
  }));
}
/** 每款游戏：服务器上存着几个房间（含没人、等待清理的）、其中几个现在有人连着 */
function roomStats() {
  const size = (s: any): number => (s ? (s.rooms?.size ?? s.size ?? 0) : 0);
  const stores = allStores();
  const withPeople: Record<string, number> = {};
  for (const [name] of tableRooms()) {
    const code = gameCodeOf(name);
    if (code) withPeople[code] = (withPeople[code] ?? 0) + 1;
  }
  return Object.entries(stores)
    .map(([code, s]) => ({ code, game: GAME_NAMES[code] ?? code, rooms: size(s), withPeople: withPeople[code] ?? 0 }))
    .filter((g) => g.rooms > 0 || g.withPeople > 0)
    .sort((a, b) => b.withPeople - a.withPeople || b.rooms - a.rooms);
}

// 每日统计：每 2 秒看一遍有人连着的牌桌，数打完几局、哪些设备真的在玩
const watchTables = createTableWatch((game, solo) => stats.countDone(game, solo));
// Local-only personal history travels on the already-open site connection.
let historySinks = new Map<string, Array<{emit(event: string, packet: unknown): unknown}>>();
const personalHistory = createPersonalPlayHistory((device, packet) => {
  if(device.startsWith("account:")) {try {accounts?.accountRecord(device.slice(8),packet);}catch{console.warn("个人账号档案暂未保存");}return;}
  for (const sink of historySinks.get(device) ?? []) sink.emit("history:record", packet);
}, KEEPS_ROOMS ? join(DATA, "../personal-play-rounds.json") : undefined);
function updatePersonalHistory(now: number, tables: HistoryTable[]) {
  historySinks = new Map();
  for (const socket of [...io.of("/site").sockets.values(), ...io.of("/clever").sockets.values()]) {
    const d = deviceOf.get(socket.id);
    if (!d || isStranger(d)) continue;
    const sinks = historySinks.get(d.id) ?? []; sinks.push(socket); historySinks.set(d.id, sinks);
  }
  const seen = new Set(tables.map(t => t.name));
  // Empty rooms may still exist. Preserve their round ID across a reconnect;
  // an abandoned/deleted table must not create a new match on the next sample.
  for (const name of personalHistory.trackedRooms()) {
    if (seen.has(name)) continue;
    const {key, code, room} = roomOfTable(name);
    if (!room) continue;
    tables.push({name, game: key === "dp" ? dpStore.rooms.get(code)?.file.mode ?? key : key,
      marker: historyMarker(room), state: historyTableState(tableState(key, room), room), members: new Set()});
  }
  personalHistory.sample(tables, now);
  try {accounts?.flushHistory();}catch{console.warn("个人账号档案暂未保存");}
}

/** 牌桌现在的状态；房间表里找不到的（刚解散）当作没开局 */
function roomOfTable(name: string) {
  const at = name.indexOf(":"), key = at < 0 ? "dbd" : name.slice(0, at), code = name.slice(at + 1);
  const s = (allStores() as Record<string, unknown>)[key] as { rooms?: Map<string, unknown>; get?(code: string): unknown } | undefined;
  return { key, code, room: s?.rooms?.get(code) ?? s?.get?.(code) };
}
function playCheck(code: string) {
  for (const [key, s] of Object.entries(allStores())) {
    if (key === "party") continue;
    const store = s as { rooms?: Map<string, unknown>; get?(code: string): unknown } | undefined;
    const room = (store?.rooms?.get(code) ?? store?.get?.(code)) as { file?: unknown; state?: unknown } | undefined;
    if (room) return { state: tableState(key, room), table: { file: room.file, state: room.state } };
  }
  return { state: "none" };
}
setInterval(() => {
  const now = Date.now(), tables: TableSeen[] = [], seated = new Set<string>(), personalTables: HistoryTable[] = [];
  let participation = 0;
  for (const [name, members] of tableRooms()) {
    if (!gameCodeOf(name)) continue;
    const game = statsGameName(name, (code) => dpStore.rooms.get(code)?.file.mode);
    if (!game) continue;
    const { key, code, room } = roomOfTable(name);
    const state = tableState(key, room), people = new Set<string>();
    const last = lastActive.get(name) ?? 0;
    for (const id of members) {
      const device = deviceOf.get(id);
      people.add(device?.id ?? id);
      // 挂在牌桌上没人动的不算今天玩过
      if (device && state === "play" && now - last < 2 * 60_000) stats.countPlayer(device);
    }
    const sockets = key === "ds" ? io.of("/deep-sea").sockets : key === "clever" ? io.of("/clever").sockets : io.sockets.sockets;
    participation += countActiveTableDevices({ game: key, state, room, now,
      lastActivity: lastTableActivity.get(name),
      members: [...members].flatMap(id => {
        const socket = sockets.get(id);
        return socket ? [{ code, socketId: id, deviceId: deviceOf.get(id)?.id, data: socket.data }] : [];
      }),
    });
    tables.push({ room: name, game, state, people: people.size });
    try {
    const historyMembers = new Set<string>();
    for (const id of members) {
      const d = deviceOf.get(id), socket = sockets.get(id);
      if(socket && eligibleTableConnection(key,code,room,socket.data)) {
        const uid=accountFromSocket(socket);
        if(uid)historyMembers.add("account:"+uid);
        else if(d&&!isStranger(d)&&!accountBound.has(socket.id))historyMembers.add(d.id);
      }
    }
    if (room) personalTables.push({ name, game: key === "dp" ? dpStore.rooms.get(code)?.file.mode ?? key : key,
      marker: historyMarker(room), state: historyTableState(state, room), members: historyMembers,
      lastActivity: lastTableActivity.get(name) });
    } catch (error) { console.warn("个人牌桌记录暂未更新", String(error)); }

    if (state !== "wait" && now - (last || STARTED_AT) < 30 * 60_000) for (const id of people) seated.add(id);
  }
  // WT never joins tableRooms(); only the new metric observes its authenticated
  // seat bindings. Existing health guard and daily statistics stay unchanged.
  const wtTables = new Map<string, Set<string>>();
  for (const { code, socketId } of wtStore?.statsPlayingBindings() ?? []) {
    const last = lastTableActivity.get("wt:" + code);
    if (last === undefined || now - last >= 30 * 60_000) continue;
    let devices = wtTables.get(code);
    if (!devices) wtTables.set(code, devices = new Set());
    const id = deviceOf.get(socketId)?.id;
    devices.add(id ? `device:${id}` : `socket:${socketId}`);
  }
  for (const devices of wtTables.values()) participation += devices.size;
  // Witch Town has authenticated bindings rather than Socket.IO game rooms.
  try {
  const wtHistory = new Map<string, Set<string>>();
  for (const socket of io.sockets.sockets.values()) {
    const code = wtStore?.statsBindingCode(socket.id), d = deviceOf.get(socket.id);
    if(!code)continue;
    const uid=accountFromSocket(socket);
    const member=uid?"account:"+uid:(d&&!isStranger(d)&&!accountBound.has(socket.id)?d.id:null);
    if(!member)continue;
    const members=wtHistory.get(code)??new Set<string>();members.add(member);wtHistory.set(code,members);
  }
  for (const [code, members] of wtHistory) {
    const name = "wt:" + code, {room} = roomOfTable(name);
    if (room) personalTables.push({name, game: "wt", marker: historyMarker(room), state: historyTableState(tableState("wt", room), room),
      members, lastActivity: lastTableActivity.get(name)});
  }
  // Never let optional personal history affect game processing or site metrics.
  updatePersonalHistory(now, personalTables);
  } catch (error) { console.warn("个人游玩记录暂未更新", String(error)); }

  atTables = seated;
  activeTableDevices = participation;
  for (const [name, at] of lastTableActivity) if (now - at >= 30 * 60_000) lastTableActivity.delete(name);
  stats.live(siteNow.size, seated.size);
  watchTables(tables);
}, 2_000).unref();
setInterval(() => stats.saveDisk(), 60_000).unref();

// 旧口径的开局数和连接峰值，为了能和以前比，照旧记着：每分钟看一眼哪些房间 2 分钟内有人操作、且至少 2 个连接；每 10 分钟存一次
setInterval(() => {
  const now = Date.now();
  const active: Array<{ game: string; room: string }> = [];
  for (const [name, members] of tableRooms()) {
    if (io.sockets.sockets.has(name) || members.size < 2) continue;
    const t = lastActive.get(name);
    if (!t || now - t > 2 * 60_000) continue;
    const game = statsGameName(name, (code) => dpStore.rooms.get(code)?.file.mode);
    if (game) active.push({ game, room: name });
  }
  stats.sample(active, io.of("/").sockets.size);
}, 60_000).unref();
setInterval(() => void stats.save(), 10 * 60_000).unref();

// 没读回来的对局（存档坏了，或新版本不认旧存档）：把那个房间的人带回房间选游戏
{
  const stores: Record<string, { has(code: string): boolean } | undefined> = roomMaps();
  // 传情画意、伪画家共用绘画派对的房间；没登记在 allStores 里的游戏一律当作还在，宁可不动它
  const lost = partyStore.releaseLost((game, code) => stores[game === "tp" || game === "fa" ? "dp" : game]?.has(code) ?? true);
  if (lost.length) console.warn("这些对局没能接回，已回到房间：", lost.join("、"));
}
if (KEEPS_ROOMS) {
  markAlive(join(DATA, ".."));
  setInterval(() => markAlive(join(DATA, "..")), 5_000).unref();
}

// 部署新版本时 Render 会给旧服务器发 SIGTERM，再等约 30 秒才强制关掉：
// 先通过 /site 频道（每个页面都连着，不算进在线人数）推送提示，再退出。
// 存档留得住时只等 2 秒，越快换好玩家等得越短；留不住时多等一会儿，让大家看清提示。
let stopping = false;
const shutdown = () => {
  if (stopping) return;
  stopping = true;
  io.of("/site").emit("notice", KEEPS_ROOMS
    ? "网站正在更新，稍等一会儿会自动接回，这一局接着打"
    : "网站正在更新新版本，马上会断开，当前对局会中断；稍等 1 分钟后刷新页面即可");
  console.log("收到 SIGTERM：已提示玩家，准备退出");
  stats.saveDisk();
  personalHistory.save();
  try {accounts?.flushHistory();}catch{console.warn("个人账号档案暂未保存");}
  void stats.save();
  setTimeout(() => {
    stats.saveDisk();
    runEngineClose(io);
    if (KEEPS_ROOMS) {
      try { partyStore.saveChats(); } catch (error) { console.warn("聊天没存下", String(error)); }
      markAlive(join(DATA, ".."));
    }
    process.exit(0);
  }, KEEPS_ROOMS ? 2_000 : 15_000);
};
process.on("SIGTERM", shutdown);
// Windows 发不了 SIGTERM（会直接强杀），验收脚本改用进程间消息走同一套停机
if (process.send) process.on("message", m => { if (m === "SIGTERM") shutdown(); });
