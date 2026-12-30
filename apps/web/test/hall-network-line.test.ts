import { describe, expect, test } from "vitest";
import { hallNetworkLine } from "../src/HallNetworkSwitch.tsx";

describe("official hall network entrances", () => {
  test("main entrance shows only the two approved backup origins", () => {
    expect(hallNetworkLine("https://43-132-188-224.sslip.io")).toEqual({
      current: "https://43-132-188-224.sslip.io/",
      title: "备用线路",
      destinations: ["https://152-175-245-117.sslip.io/", "https://152.175.245.117.nip.io/"],
    });
  });
  test.each([
    ["https://152-175-245-117.sslip.io", "https://152.175.245.117.nip.io/"],
    ["https://152.175.245.117.nip.io", "https://152-175-245-117.sslip.io/"],
  ])("backup entrance %s offers the main hall and the other approved alias", (origin, alternative) => {
    const result = hallNetworkLine(origin);
    expect(result).toEqual({
      current: origin + "/", title: "返回主站",
      destinations: ["https://43-132-188-224.sslip.io/", alternative],
    });
    expect(result!.destinations).not.toContain(result!.current);
  });
  test.each([
    "http://localhost:3418", "https://test.example", "https://dbd-boardgame-8qky.onrender.com",
    "http://43-132-188-224.sslip.io", "https://43-132-188-224.sslip.io:444",
    "https://43-132-188-224.sslip.io.test.example", "https://152-175-245-117.sslip.io.attacker.example",
    "https://43-132-188-224.sslip.io/?room=ABC123&token=local-secret",
    "https://152-175-245-117.sslip.io/", "https://152.175.245.117.nip.io:443",
    "https://152-175-245-117.sslip.io#wrong",
  ])("does not activate for %s", origin => {
    expect(hallNetworkLine(origin)).toBeNull();
  });
});