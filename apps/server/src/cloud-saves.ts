// 长期存档：Render 免费方案没有持久磁盘，每次部署/重启都会清空 data/。
// 需要长期保留的小文件（例如魔王试炼冒险团存档）额外写进一个私有 GitHub 仓库，启动时再拉回来。
// 环境变量：SAVES_GITHUB_REPO（如 owner/zailai-saves），SAVES_GITHUB_TOKEN（缺省用 FEEDBACK_GITHUB_TOKEN）。
// 没配置时什么都不做，游戏照常只存本地文件。

type Remote = { repo: string; token: string };

function remote(): Remote | null {
  const repo = process.env.SAVES_GITHUB_REPO;
  const token = process.env.SAVES_GITHUB_TOKEN || process.env.FEEDBACK_GITHUB_TOKEN;
  return repo && token ? { repo, token } : null;
}

const headers = (r: Remote) => ({
  authorization: `Bearer ${r.token}`,
  accept: "application/vnd.github+json",
  "content-type": "application/json",
  "user-agent": "zailai-yiju-saves",
});

export const cloudSavesEnabled = () => remote() !== null;

/** 某个文件夹下的全部存档：[文件名, 内容] */
export async function pullFolder(folder: string): Promise<Array<[string, string]>> {
  const r = remote();
  if (!r) return [];
  const res = await fetch(`https://api.github.com/repos/${r.repo}/contents/${folder}`, { headers: headers(r) });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`读取云端存档目录失败 ${res.status}`);
  const items = (await res.json()) as Array<{ name: string; path: string; type: string; sha: string }>;
  const out: Array<[string, string]> = [];
  for (const it of items.filter((x) => x.type === "file" && x.name.endsWith(".json"))) {
    const f = await fetch(`https://api.github.com/repos/${r.repo}/contents/${it.path}`, { headers: { ...headers(r), accept: "application/vnd.github.raw+json" } });
    if (!f.ok) { console.warn("云端存档读取失败", it.path, f.status); continue; }
    shas.set(it.path, it.sha);
    out.push([it.name, await f.text()]);
  }
  return out;
}

const shas = new Map<string, string>();
/** 最近一次排进队列（或已写好）的内容：相同就不再上传 */
const lastQueued = new Map<string, string>();
const queue = new Map<string, string>();
let running = false;

/** 后台写一个存档（内容没变就跳过；同一文件连续多次只写最后一次）。不阻塞游戏。 */
export function pushSave(path: string, content: string) {
  if (!remote() || lastQueued.get(path) === content) return;
  lastQueued.set(path, content);
  queue.set(path, content);
  void drain();
}

async function drain() {
  if (running) return;
  running = true;
  try {
    while (queue.size) {
      const [path, content] = queue.entries().next().value as [string, string];
      queue.delete(path);
      try {
        await putFile(path, content);
      } catch (e) {
        if (lastQueued.get(path) === content) lastQueued.delete(path); // 失败了，下次保存时再试
        console.warn("云端存档写入失败", path, e instanceof Error ? e.message : e);
      }
    }
  } finally {
    running = false;
  }
}

async function putFile(path: string, content: string, retry = true): Promise<void> {
  const r = remote()!;
  const url = `https://api.github.com/repos/${r.repo}/contents/${path}`;
  if (!shas.has(path)) {
    const head = await fetch(url, { headers: headers(r) });
    if (head.ok) shas.set(path, ((await head.json()) as { sha: string }).sha);
  }
  const res = await fetch(url, {
    method: "PUT",
    headers: headers(r),
    body: JSON.stringify({
      message: `save ${path}`,
      content: Buffer.from(content, "utf8").toString("base64"),
      ...(shas.has(path) ? { sha: shas.get(path) } : {}),
    }),
  });
  if (res.status === 409 || res.status === 422) {
    // sha 过期（别的实例写过）：重新取一次再写
    shas.delete(path);
    if (retry) return putFile(path, content, false);
  }
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 160)}`);
  shas.set(path, ((await res.json()) as { content: { sha: string } }).content.sha);
}
