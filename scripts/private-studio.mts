// An original, deliberately uneven ticket workshop for loopback play.
// No profile is installed in the lobby, normal preview or online server.
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";
import type { WorkshopOptions } from "../apps/server/src/journal-workshop.ts";

export const studio: WorkshopOptions = {
  ticket: "plain",
  revisit: true,
  powers: {
    靛蓝: "lens",
    归帆: "harbor",
    琥珀: { cap: 2 },
    竹纸: "stamp",
    林间: { cap: 3 },
    烟波: "lens",
    陶土: { cap: 4 },
  },
  exhibits: [
    {
      needs: [],
      items: [
        { id: "靛蓝", effect: "badge" },
        { id: "陶土", effect: "badge" },
        { id: "琥珀", effect: "badge" },
      ],
    },
    {
      needs: [0],
      items: [
        { id: "漂流", effect: "move" },
        { id: "风车", effect: "orbit" },
        { id: "竹纸", effect: "badge" },
      ],
    },
    { needs: [1], items: [{ id: "归帆", effect: "badge" }] },
    {
      needs: [2],
      items: [
        { id: "联展", effect: "share" },
        { id: "林间", effect: "badge" },
        { id: "烟波", effect: "badge" },
      ],
      retire: ["陶土"],
    },
  ],
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(process.env.PORT ?? 3499);
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error("端口超出范围");
  const root =
    process.env.TABLE_PREVIEW_DATA ||
    join(homedir(), ".local", "state", "private-studio-v1", String(port));
  const { http } = startThresholdPreview(root, studio);
  http.listen(port, "127.0.0.1", () => {
    console.log(
      "仅限本机：http://127.0.0.1:" +
        port +
        "。选择旅程手帐，首局胜者登记后同桌再开。",
    );
  });
}
