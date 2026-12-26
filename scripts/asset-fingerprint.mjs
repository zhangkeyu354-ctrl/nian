// 计算 apps/web/public 下所有静态素材的指纹（路径 + 内容哈希）。
// GitHub Pages 部署时把总指纹写到 fingerprint.txt、每个文件的哈希写到 manifest.json；
// 服务器启动时算同样的一份，逐个文件比对，内容一样的才转发到 Pages（见 apps/server/src/asset-cdn.ts）。
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
/** 每个素材的内容哈希：{ "assets/hall/nm-card.webp": "sha1…" }，按目录顺序 */
export function assetManifest(root) {
  const files = [];
  const walk = (d) => {
    for (const n of readdirSync(d).sort()) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(join(root, "assets"));
  walk(join(root, "fonts"));
  return Object.fromEntries(files.map((f) => [relative(root, f).split("\\").join("/"), createHash("sha1").update(readFileSync(f)).digest("hex")]));
}
/** 整份清单合成的一个总指纹 */
export function manifestFingerprint(manifest) {
  const h = createHash("sha1");
  for (const [path, hash] of Object.entries(manifest)) h.update(path + "\0" + hash + "\n");
  return h.digest("hex");
}
export const assetFingerprint = (root) => manifestFingerprint(assetManifest(root));
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const manifest = assetManifest(process.argv[2] ?? "apps/web/public");
  process.stdout.write(process.argv.includes("--manifest") ? JSON.stringify(manifest) : manifestFingerprint(manifest));
}
