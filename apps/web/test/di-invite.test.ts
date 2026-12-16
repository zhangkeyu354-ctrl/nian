import { describe, expect, it } from "vitest";
import { diInvitation, diPreviewOrigins, isDILanOrigin } from "../../../packages/shared/src/di-invite.ts";

describe("画里有鬼 · 局域网邀请", () => {
  const loopback = new URL("http://localhost:3438/?game=di");
  it("只接受启动器提供的私网 IPv4，队列顺序稳定并去重", () => {
    expect(diPreviewOrigins("192.168.22.4,172.25.2.44,10.8.99.9,172.32.2.44,127.0.0.1,192.168.22.4,1.2.3.4,192.168.999.0",3438)).toEqual([
      "http://192.168.22.4:3438", "http://172.25.2.44:3438", "http://10.8.99.9:3438",
    ]);
    expect(diPreviewOrigins("192.168.22.4",0)).toEqual([]);
  });
  it("从 localhost 分享私网地址，地址缺失时不把 localhost 当邀请发送", () => {
    expect(diInvitation(loopback,"ABC123","http://192.168.22.4:3438")).toBe("http://192.168.22.4:3438/?game=di&room=ABC123");
    expect(diInvitation(loopback,"ABC123")).toBeNull();
    expect(diInvitation(new URL("http://[::1]:3438"),"ABC123","http://127.0.0.1:3438")).toBeNull();
  });
  it("局域网客户端仍分享自己能访问的地址，HTTPS 不更改来源，不拼入其他参数", () => {
    expect(diInvitation(new URL("http://192.168.22.4:3438"),"ABC123")).toBe("http://192.168.22.4:3438/?game=di&room=ABC123");
    expect(diInvitation(new URL("https://game.test/?secret=preserve-no-secret"),"ABC123","http://192.168.22.4:3438")).toBe("https://game.test/?game=di&room=ABC123");
    expect(diInvitation(loopback,"123#?4","http://192.168.22.4:3438")).toBeNull();
    expect(isDILanOrigin("http://192.168.22.4:3438/abc")).toBe(false);
  });
});
