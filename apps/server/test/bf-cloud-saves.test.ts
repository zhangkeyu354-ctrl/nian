// 魔王试炼冒险团长期存档：服务器磁盘被清空（Render 部署/重启）后，凭存档码仍能继续
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BFRoomStore } from "../src/bf-rooms.ts";

/** 假的 GitHub 仓库：只实现 contents 接口里用到的部分 */
function fakeGitHub() {
  const files = new Map<string, { text: string; sha: string }>();
  let n = 0;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const path = decodeURIComponent(url.split("/contents/")[1] ?? "");
    const method = init?.method ?? "GET";
    const raw = String((init?.headers as Record<string, string>)?.accept ?? "").includes("raw");
    if (method === "PUT") {
      const body = JSON.parse(String(init!.body));
      const cur = files.get(path);
      if (cur && body.sha !== cur.sha) return new Response("{}", { status: 409 });
      const sha = "sha" + ++n;
      files.set(path, { text: Buffer.from(body.content, "base64").toString("utf8"), sha });
      return new Response(JSON.stringify({ content: { sha } }), { status: 200 });
    }
    const f = files.get(path);
    if (f) return raw ? new Response(f.text) : new Response(JSON.stringify({ sha: f.sha }));
    const kids = [...files.entries()].filter(([p]) => p.startsWith(path + "/"));
    if (kids.length) return new Response(JSON.stringify(kids.map(([p, v]) => ({ name: p.split("/").pop(), path: p, type: "file", sha: v.sha }))));
    return new Response("{}", { status: 404 });
  });
  return { files, fetchMock };
}

const flush = () => new Promise((r) => setTimeout(r, 20));

describe("魔王试炼：冒险团长期存档", () => {
  beforeEach(() => {
    process.env.SAVES_GITHUB_REPO = "owner/saves";
    process.env.SAVES_GITHUB_TOKEN = "t";
  });
  afterEach(() => {
    delete process.env.SAVES_GITHUB_REPO;
    delete process.env.SAVES_GITHUB_TOKEN;
    vi.unstubAllGlobals();
  });

  it("存档写到云端；换一台全新的服务器（磁盘清空）启动后拉回来，存档码照样能继续", async () => {
    const gh = fakeGitHub();
    vi.stubGlobal("fetch", gh.fetchMock);
    const st = new BFRoomStore(mkdtempSync(join(tmpdir(), "bf-cloud-")));
    await st.cloudReady;
    const r1 = st.create();
    const a = r1.claim("甲");
    r1.lobby(a, { type: "PICK", race: "dwarf", cls: "warrior" });
    r1.lobby(a, { type: "ADD_BOT" });
    r1.lobby(a, { type: "START" });
    const code = r1.file.campaignCode!;
    r1.file.campaign!.progress = 4;
    st.save(r1);
    st.save(r1); // 内容没变：不重复上传
    await flush();
    expect(JSON.parse(gh.files.get(`bf-campaigns/${code}.json`)!.text).progress).toBe(4);
    const puts = gh.fetchMock.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === "PUT").length;

    // 全新磁盘 = Render 重新部署
    const st2 = new BFRoomStore(mkdtempSync(join(tmpdir(), "bf-cloud-")));
    await st2.cloudReady;
    const r2 = st2.create();
    const x = r2.claim("甲");
    r2.lobby(x, { type: "LOAD_CAMPAIGN", code });
    expect(r2.file.campaign!.progress).toBe(4);
    expect(puts).toBe(1);
  });

  it("没配置云端时照常只存本地，不报错", async () => {
    delete process.env.SAVES_GITHUB_REPO;
    const st = new BFRoomStore(mkdtempSync(join(tmpdir(), "bf-cloud-")));
    await st.cloudReady;
    const r = st.create();
    const a = r.claim("甲");
    r.lobby(a, { type: "PICK", race: "dwarf", cls: "warrior" });
    r.lobby(a, { type: "ADD_BOT" });
    r.lobby(a, { type: "START" });
    expect(() => st.save(r)).not.toThrow();
  });

  it("服务器上找不到时，用玩家浏览器里的备份恢复，并重新存好", async () => {
    delete process.env.SAVES_GITHUB_REPO;
    const st = new BFRoomStore(mkdtempSync(join(tmpdir(), "bf-cloud-")));
    const r1 = st.create();
    const a = r1.claim("甲");
    r1.lobby(a, { type: "PICK", race: "dwarf", cls: "warrior" });
    r1.lobby(a, { type: "ADD_BOT" });
    r1.lobby(a, { type: "START" });
    const code = r1.file.campaignCode!;
    r1.file.campaign!.progress = 2;
    const backup = structuredClone(r1.file.campaign);

    const st2 = new BFRoomStore(mkdtempSync(join(tmpdir(), "bf-cloud-")));
    const r2 = st2.create();
    const x = r2.claim("甲");
    expect(() => r2.lobby(x, { type: "LOAD_CAMPAIGN", code })).toThrow("BF_NO_CAMPAIGN");
    expect(() => r2.lobby(x, { type: "LOAD_CAMPAIGN", code, backup: { heroes: "坏数据" } })).toThrow("BF_NO_CAMPAIGN");
    r2.lobby(x, { type: "LOAD_CAMPAIGN", code, backup });
    expect(r2.file.campaign!.progress).toBe(2);
    expect(r2.file.campaignCode).toBe(code);
    st2.save(r2);
    const r3 = st2.create();
    const y = r3.claim("甲");
    r3.lobby(y, { type: "LOAD_CAMPAIGN", code });
    expect(r3.file.campaign!.progress).toBe(2);
  });
});
