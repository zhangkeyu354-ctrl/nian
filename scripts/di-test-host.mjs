/** Test process only. Some isolated runners forbid the OS interface query Node uses for printing LAN links. */
import os from "node:os";
import { syncBuiltinESMExports } from "node:module";
try { os.networkInterfaces(); }
catch (e) {
  if (!/uv_interface_addresses.*(?:permission|system error 1)/i.test(String(e))) throw e;
  os.networkInterfaces = () => ({});
  syncBuiltinESMExports();
}
