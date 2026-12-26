/**
 * 素材 CDN（GitHub Pages）：.github/workflows/assets-pages.yml 把 apps/web/public 的图片、音效、字体发布到 Pages，
 * 并写 fingerprint.txt（总指纹）和 manifest.json（每个文件的哈希）。
 *
 * 逐个文件比对：Pages 上内容一样的才转发，不一样的由网站自己提供。
 * 以前只比总指纹，主线改了一个字体、网站还没部署，所有图片就全部退回网站自己发（2026-12-26 玩家反映卡）。
 */
import { manifestFingerprint } from "../../../scripts/asset-fingerprint.mjs";

type Manifest = Record<string, string>;

export class AssetCdn {
  local = "";
  remote = "";
  error = "";
  private readonly files: Manifest;
  /** 可以转发的文件；null = 全部一致 */
  private same: Set<string> | null = new Set();

  constructor(readonly base: string, files: Manifest, private readonly get: typeof fetch = fetch) {
    this.files = files;
    this.local = manifestFingerprint(files);
  }

  /** 能转发的文件数 */
  get count() { return this.same ? this.same.size : Object.keys(this.files).length; }
  get total() { return Object.keys(this.files).length; }

  /** pathname 已经解码过，例如 /assets/hall/nm-card.webp */
  serves(pathname: string) {
    const path = pathname.replace(/^\//, "");
    return Object.hasOwn(this.files, path) && (this.same === null || this.same.has(path));
  }

  async check() {
    try {
      const mark = (await this.read("/fingerprint.txt")).trim();
      // 总指纹没变就不用再下载清单
      if (mark === this.remote && !this.error) return;
      let same: Set<string> | null = null;
      if (mark !== this.local) {
        const remote = JSON.parse(await this.read("/manifest.json")) as Manifest;
        same = new Set(Object.keys(this.files).filter((path) => Object.hasOwn(remote, path) && remote[path] === this.files[path]));
      }
      this.same = same;
      this.remote = mark;
      this.error = "";
      console.log(`素材 CDN：${this.count}/${this.total} 个文件转发到 ${this.base}`);
    } catch (e) {
      this.same = new Set();
      this.error = "fetch: " + String(e).slice(0, 120);
    }
  }

  private async read(path: string) {
    const r = await this.get(this.base + path + "?t=" + Date.now(), { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw Error(path + " HTTP " + r.status);
    return r.text();
  }
}
