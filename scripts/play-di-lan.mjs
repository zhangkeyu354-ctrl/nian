/** Launch the reviewed candidate without a tunnel or a production deployment. */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isPrivateDIAddress } from "../packages/shared/src/di-invite.ts";
const root = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2), lan = args.includes("--lan"), open = args.includes("--open");
const portArg = args.find(arg => arg.startsWith("--port="));
const port = Number(portArg?.slice(7) || 3438);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error("请选择 1024–65535 的本地端口");
if (Number(process.versions.node.split(".")[0]) < 24) throw Error("请先安装 Node.js 24");
if (!existsSync(join(root,"dist/web/index.html"))) throw Error("首次打开前请在此目录运行 npm run build");
const preferred = args.find(arg => arg.startsWith("--lan-ip="))?.slice(9);
if (preferred !== undefined && (!lan || !isPrivateDIAddress(preferred))) throw Error("--lan-ip 只接受 --lan 下的私网 IPv4 地址");
let localIPs = [];
if (lan) {
  try {
    const priority = name => /wifi|wi[- ]?fi|wlan|wireless|(^wl)/i.test(name) ? 0 : /virtual|veth|docker|vpn|wsl|hyper[- ]?v|vmware/i.test(name) ? 2 : 1;
    localIPs = Object.entries(networkInterfaces()).sort(([a],[b]) => priority(a) - priority(b)).flatMap(([,info]) =>
      (info ?? []).filter(i => !i.internal && i.family === "IPv4" && isPrivateDIAddress(i.address)).map(i => i.address));
  } catch { /* operating system or isolated test runner may not expose interfaces */ }
  if (preferred) localIPs.unshift(preferred);
  localIPs = [...new Set(localIPs)].slice(0, 8);
}
const data = resolve(root,"data/drawing-impostor-preview");
const url = "http://localhost:" + port + "/?game=di";
console.log("\n画里有鬼 · 本地试玩。没有开启公网转发。");
const child = spawn(process.execPath, ["--import","tsx","apps/server/src/main.ts"], {
  cwd: root, env: { ...process.env, HOST: lan ? "0.0.0.0" : "127.0.0.1", PORT: String(port),
    ASSET_CDN_BASE:"off", DI_PREVIEW_LAN_IPS:localIPs.join(","), DBD_DATA_DIR: join(data,"rooms"), DI_DATA_DIR: join(data,"di"), DBD_PUBLIC_URL:"", RENDER_EXTERNAL_URL:"", PUBLIC_URL:"" },
  stdio: "inherit",
});
child.on("exit", code => process.exitCode = code ?? 1);
process.on("SIGINT",()=>child.kill("SIGINT"));
process.on("SIGTERM",()=>child.kill("SIGTERM"));
let launched = false, tries = 0;
const wait = setInterval(async () => {
  if (++tries > 30 || child.exitCode !== null) { clearInterval(wait); return; }
  try {
    const r = await fetch("http://127.0.0.1:"+port+"/api/health",{signal:AbortSignal.timeout(1000)});
    if (!r.ok || launched) return;
    launched=true; clearInterval(wait);
    console.log("\n本机试玩：" + url);
    if (lan) {
      for (const ip of localIPs) console.log("同一个 Wi-Fi 的手机：http://" + ip + ":" + port + "/?game=di");
      if (!localIPs.length) console.log("尚未找到私网 IPv4。检查 Wi-Fi，或带 --lan-ip=你的私网IPv4 重开。不要转发 localhost。");
    }
    if (open && process.platform === "win32") spawn("cmd.exe", ["/d","/c","start","",url], { stdio:"ignore",windowsHide:true,detached:true }).unref();
  } catch { /* wait for the local server */ }
},650);
