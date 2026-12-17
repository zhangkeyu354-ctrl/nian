// A validation fixture runner, not a public deck builder.
import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";
import {
  compileDeckCheck,
  deckCheckExample,
  deckCheckLayered,
} from "../packages/threshold/src/deck-check.ts";

export function startDeckCheck(root: string, spec: unknown = deckCheckExample) {
  return startThresholdPreview(root, undefined, { deckCheck: spec });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const file = process.argv[2];
  let spec: unknown = deckCheckExample;
  if (file === "--fold" || file === "--line") {
    spec = deckCheckLayered[file === "--fold" ? "fold" : "line"];
  } else if (file !== undefined) {
    const meta = statSync(file);
    if (!meta.isFile() || meta.size > 16_384)
      throw Error("验牌表文件需为 16 KiB 内的 JSON");
    spec = JSON.parse(readFileSync(file, "utf8"));
  }
  const { summary } = compileDeckCheck(spec);
  const port = Number(process.env.PORT ?? 3502);
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw Error("端口无效");
  const dir =
    process.env.TABLE_PREVIEW_DATA ||
    join(
      homedir(),
      ".local",
      "state",
      "private-deck-check-v1",
      String(port),
      summary.key,
    );
  const { http } = startDeckCheck(dir, spec);
  http.listen(port, "127.0.0.1", () =>
    console.log(
      "私有验牌台：http://127.0.0.1:" +
        port +
        "；牌表 " +
        summary.key.slice(0, 12),
    ),
  );
}
