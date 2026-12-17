// Separate, single-profile local experiment. Not imported by the default
// preview, public server, site or custom workshop launcher.
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";

export const startLocalResponse = (folder: string) =>
  startThresholdPreview(folder, undefined, "seal");

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(process.env.PORT ?? 3501);
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error("端口超出范围");
  const folder =
    process.env.TABLE_PREVIEW_DATA ||
    join(homedir(), ".local", "state", "private-response-v1", String(port));
  const { http } = startLocalResponse(folder);
  http.listen(port, "127.0.0.1", () =>
    console.log("仅限本机：http://127.0.0.1:" + port + "，独立收印演练。"),
  );
}
