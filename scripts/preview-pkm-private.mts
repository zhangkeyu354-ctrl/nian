import {stagePkmFanArt} from "./pkm-fan-preview-stage.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, copyFileSync, existsSync, fstatSync, linkSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { PKM_BALLS, PKM_KOREAN_CARDS, type PkmBall } from "../packages/splendor-pokemon/src/index.ts";

const [approval, input, portArg, extra] = process.argv.slice(2);
assert(approval === "--owner-local" && input && !extra, "用法：node --import tsx scripts/preview-pkm-private.mts --owner-local <解压后的本人私存素材目录> [端口]");
assert(!process.env.RENDER_EXTERNAL_URL && !process.env.DBD_PUBLIC_URL, "私览不能作为外网或线上服务启动");
const port = Number(portArg ?? "3400");
assert(Number.isInteger(port) && port >= 1024 && port <= 65535, "请使用本机可用的 1024–65535 端口");
const repo = realpathSync(process.cwd());
assert(existsSync(join(repo, "apps/server/src/main.ts")), "请从仓库根目录执行");
const source = realpathSync(resolve(input));
const build = realpathSync(join(repo, "dist/web"));
const outsideSource = relative(repo, source);
assert(outsideSource === ".." || outsideSource.startsWith(".." + sep) || isAbsolute(outsideSource), "素材必须在源码仓库和构建目录之外");
assert(!existsSync(join(build, "__pkm-private")), "正常生产构建不能含本机牌图");
const index = readFileSync(join(build, "index.html"), "utf8");
assert(!index.includes("/__pkm-private/manifest.js") && index.includes("<head>"), "标准构建页无效");
const files: unknown = JSON.parse(readFileSync(join(source, "asset-preview.json"), "utf8"));
assert(files && typeof files === "object" && !Array.isArray(files));
type Asset = { file: string; width: 600; height: 720; source: "korean-crop" | "korean-role-reference" | "official-dex"; sha256: string };
const entries = files as Record<string, Partial<Asset>>;
const expected = PKM_KOREAN_CARDS.map(c => c.id).sort();
assert.equal(expected.length, 90, "韩版本体应有 90 个卡号");
assert.deepEqual(Object.keys(entries).sort(), expected, "素材包牌号与已审韩版本体不一致");
function webpDimensions(bytes: Buffer): [number, number] | null {
  if (bytes.length < 30 || bytes.toString("ascii", 0, 4) !== "RIFF"
    || bytes.toString("ascii", 8, 12) !== "WEBP" || bytes.readUInt32LE(4) + 8 !== bytes.length) return null;
  switch (bytes.toString("ascii", 12, 16)) {
    case "VP8 ":
      if (bytes.subarray(23, 26).toString("hex") !== "9d012a") return null;
      return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
    case "VP8L": {
      if (bytes[20] !== 0x2f) return null;
      const bits = bytes.readUInt32LE(21);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
    case "VP8X":
      return (bytes[20] & 2) === 0 ? [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1] : null;
    default:
      return null;
  }
}
const map: Record<string, { src: string; width: number; height: number; source: Asset["source"] }> = {};
const images = new Map<string, Buffer>();
for (const id of expected) {
  assert(/^pkm-\d{3}-[1-3]$/.test(id));
  const asset = entries[id];
  assert(asset.file === id + ".webp" && asset.width === 600 && asset.height === 720
    && (asset.source === "korean-crop" || asset.source === "korean-role-reference" || asset.source === "official-dex")
    && asset.sha256 && /^[0-9a-f]{64}$/.test(asset.sha256), "牌图清单无效：" + id);
  const fd = openSync(join(source, asset.file), "r");
  let bytes: Buffer;
  try {
    const st = fstatSync(fd);
    assert(st.isFile() && st.size > 20 && st.size <= 250 * 1024, "错误的素材文件：" + id);
    bytes = readFileSync(fd);
  } finally { closeSync(fd); }
  assert.equal(createHash("sha256").update(bytes).digest("hex"), asset.sha256, "牌图未通过校验和验证：" + id);
  assert.deepEqual(webpDimensions(bytes), [600, 720], "牌图画幅或编码不符合约定：" + id);
  map[id] = { src: "/__pkm-private/fit/" + asset.file, width: asset.width, height: asset.height, source: asset.source };
  images.set(asset.file, bytes);
}
assert.equal(new Set(Object.values(entries).map(a => a.sha256)).size, 90, "牌图存在重复内容");
// Optional, all-or-none publisher ball faces. As with card art, nothing is written
// to the source repo or the standard build. Use the same explicit owner-local gate.
type BallAsset = { file: string; width: 64; height: 64; sha256: string };
const ballMap: Partial<Record<PkmBall, { src: string; source: "korean-publisher-token-photo"; width: 64; height: 64 }>> = {};
const ballImages = new Map<string, Buffer>();
const ballFile = join(source, "ball-preview.json");
if (existsSync(ballFile)) {
  const parsed: unknown = JSON.parse(readFileSync(ballFile, "utf8"));
  assert(parsed && typeof parsed === "object" && !Array.isArray(parsed), "原版球清单必须是对象");
  const balls = parsed as Partial<Record<PkmBall, Partial<BallAsset>>>;
  assert.deepEqual(Object.keys(balls).sort(), [...PKM_BALLS].sort(), "原版球须包含六种且不能混入其他球");
  for (const color of PKM_BALLS) {
    const file = "ball-" + color + ".png";
    const asset = balls[color];
    assert(asset?.file === file && asset.width === 64 && asset.height === 64
      && asset.sha256 && /^[0-9a-f]{64}$/.test(asset.sha256), "原版球清单无效：" + color);
    const path = join(source, file);
    const stat = lstatSync(path);
    assert(stat.isFile() && stat.size >= 33 && stat.size <= 64 * 1024, "原版球文件无效：" + color);
    const bytes = readFileSync(path);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), asset.sha256, "原版球校验和不一致：" + color);
    assert(bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
      && bytes.toString("ascii", 12, 16) === "IHDR" && bytes.readUInt32BE(16) === 64 && bytes.readUInt32BE(20) === 64,
      "原版球 PNG 尺寸或编码无效：" + color);
    assert(![...ballImages.values()].some(previous => previous.equals(bytes)), "原版球有重复图：" + color);
    ballImages.set(file, bytes);
    ballMap[color] = { src: "/__pkm-private/balls/" + file, width: 64, height: 64, source: "korean-publisher-token-photo" };
  }
}
const work = mkdtempSync(join(tmpdir(), "pkm-owner-preview-"));
const web = join(work, "web");
function copyTree(from: string, to: string) {
  mkdirSync(to);
  for (const name of readdirSync(from)) {
    if (from === build && name === "index.html") continue;
    const src = join(from, name), dst = join(to, name), stat = lstatSync(src);
    assert(!stat.isSymbolicLink(), "标准构建不应包含符号链接");
    if (stat.isDirectory()) copyTree(src, dst);
    else if (stat.isFile()) { try { linkSync(src, dst); } catch { copyFileSync(src, dst); } }
  }
}
try {
  copyTree(build, web);
  if(process.env.PKM_PRIVATE_FAN_ART)stagePkmFanArt(process.env.PKM_PRIVATE_FAN_ART,web,repo);
  const data = join(web, "__pkm-private", "fit");
  mkdirSync(data, { recursive: true, mode: 0o700 });
  for (const [name, bytes] of images) writeFileSync(join(data, name), bytes, { flag: "wx", mode: 0o600 });
  if (ballImages.size) {
    const balls = join(web, "__pkm-private", "balls");
    mkdirSync(balls, { mode: 0o700 });
    for (const [name, bytes] of ballImages) writeFileSync(join(balls, name), bytes, { flag: "wx", mode: 0o600 });
  }
  const cardManifest = "Object.defineProperty(window,'__PKM_PRIVATE_PRINT__',{value:Object.freeze(" + JSON.stringify(map) + ")});";
  const ballManifest = ballImages.size ? "Object.defineProperty(window,'__PKM_PRIVATE_BALLS__',{value:Object.freeze(" + JSON.stringify(ballMap) + ")});" : "";
  writeFileSync(join(data, "..", "manifest.js"), cardManifest + ballManifest, { flag: "wx", mode: 0o600 });
  writeFileSync(join(web, "index.html"), index.replace("<head>", '<head><script src="/__pkm-private/manifest.js"></script>'));
  let closed = false;
  const child = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    cwd: repo, stdio: "inherit", env: {
      ...process.env, HOST: "127.0.0.1", PORT: String(port), DBD_WEB_DIR: web, DBD_DATA_DIR: join(work, "rooms"),
      PKM_DATA_DIR: join(work, "pkm"), EK_DATA_DIR: join(work, "ek"),
      PKM_PRIVATE_PREVIEW: "1", SELF_PING: "0", ASSET_CDN_BASE: "off",
    },
  });
  const onSignal = () => { if (!closed) child.kill(); };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  console.log("本机私览仅监听 http://127.0.0.1:" + port + "/?game=pkm；已核 " + images.size + " 张牌图、" + ballImages.size + " 种球图，勿外传。");
  process.exitCode = await new Promise<number>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => { closed = true; resolve(code ?? (signal ? 0 : 1)); });
  });
  process.off("SIGINT", onSignal);
  process.off("SIGTERM", onSignal);
} finally { rmSync(work, { recursive: true, force: true }); }
