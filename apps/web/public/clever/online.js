// Same Socket.IO server as the hall. The invitation contains only the room code.
export async function connectRoom(titles, apply, report) {
  const main = document.querySelector("main");
  const params = new URLSearchParams(location.search);
  let code = (params.get("room") || "").trim().toUpperCase();
  let id = Number(params.get("id") || 0);
  if (!Number.isInteger(id) || !titles[id]) id = 0;
  const creating = params.has("create") && !code;
  const storage = "clever.seat.";
  let name = "",
    token = "",
    socket,
    view,
    pending = false,
    seat = -1,
    joined = false;
  const bar = document.createElement("div");
  bar.className = "rail";
  main.before(bar);
  const note = document.createElement("div");
  note.className = "network";
  note.setAttribute("role", "status");
  main.before(note);
  function tell(message) {
    note.textContent = message;
    note.hidden = !message;
  }
  function stop(message) {
    tell(message);
    main.inert = true;
  }
  const room = {
    get active() {
      return (
        joined && socket?.connected && !pending && seat === view?.state?.who
      );
    },
    get seat() {
      return seat;
    },
    get data() {
      return view;
    },
    send(op, extra = {}) {
      if (!joined || pending || !socket.connected)
        return tell("正在同步，请稍候");
      pending = true;
      socket
        .timeout(7000)
        .emit("command", { op, rev: view.rev, ...extra }, (err, res) => {
          pending = false;
          if (err) {
            stop("正在重新同步座位…");
            socket.disconnect().connect();
            return;
          }
          if (res.error) {
            tell(res.error);
            return;
          }
          sync(res);
        });
    },
  };
  function invite() {
    const url = new URL("table.html", location.href);
    url.searchParams.set("room", code);
    return url.href;
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(invite());
      tell("已复制邀请链接　" + code);
    } catch {
      window.prompt("复制邀请链接", invite());
    }
  }
  function sync(r) {
    if (!joined || r.code !== code || (view && r.rev < view.rev)) return;
    const old = view;
    view = r;
    const mine = r.state?.who === seat;
    const rows = r.players
      .map(
        (p, i) =>
          '<span class="' +
          (i === r.state?.who ? "current" : "") +
          '">' +
          (p.online ? "● " : "○ ") +
          p.name +
          (i === seat ? "（我）" : "") +
          (p.online ? "" : " 离线") +
          "</span>",
      )
      .join("");
    bar.innerHTML =
      '<button id="invite">房号 ' +
      code +
      " · 邀请</button><div>" +
      rows +
      "</div>";
    bar.querySelector("#invite").onclick = copy;
    main.inert = false;
    tell("");
    if (!r.state) {
      main.innerHTML =
        '<article class="boarding"><div class="train"></div><h2>' +
        titles[r.id] +
        "</h2><p>候车室　" +
        r.players.length +
        " / " +
        r.n +
        " 人</p><h1>" +
        code +
        '</h1><p>把房号或邀请链接发给朋友</p><button id="share">复制链接</button> ' +
        (seat === 0
          ? '<button id="launch" class="gold">发车开局</button>'
          : "<p>等房主开局</p>") +
        '<p><a href="station.html">返回选桌</a></p></article>';
      document.querySelector("#share").onclick = copy;
      if (seat === 0) {
        const button = document.querySelector("#launch");
        button.disabled =
          r.players.length !== r.n || r.players.some((p) => !p.online);
        button.onclick = () => room.send("start");
      }
      return;
    }
    if (old?.rev !== r.rev) {
      const prev = old?.state;
      apply(
        r.state,
        room,
        !prev ||
          prev.round !== r.state.round ||
          prev.dice.some((v, i) => v !== r.state.dice[i]),
      );
    }
    if (r.state.phase !== "end") {
      const actor = r.players[r.state.who];
      if (!actor.online) tell("等 " + actor.name + " 重新连接，进度已保留");
      document.title =
        (mine ? "轮到你了" : "等待 " + actor.name) + " · 聪明绝顶";
    }
  }
  function entry() {
    main.inert = false;
    main.innerHTML =
      '<article class="boarding"><div class="train"></div><h2>' +
      (creating ? "创建联机房 · " + titles[id] : "凭房号加入") +
      '</h2><form id="enter"><label>昵称<input name="nickname" maxlength="10" placeholder="玩家昵称" required></label>' +
      (creating
        ? '<label>座位数<select name="seats"><option value="2">2 人</option><option value="3">3 人</option><option value="4">4 人</option></select></label>'
        : '<label>房号<input name="code" maxlength="6" placeholder="六位房号" required></label>') +
      '<button class="gold" type="submit">' +
      (creating ? "创建房间" : "加入游戏") +
      '</button></form><p><a href="station.html">返回选桌</a></p></article>';
    const form = document.querySelector("#enter");
    form.elements.nickname.value = name;
    if (creating)
      form.elements.seats.value = ["2", "3", "4"].includes(params.get("n"))
        ? params.get("n")
        : "2";
    else form.elements.code.value = code;
    form.onsubmit = (e) => {
      e.preventDefault();
      name = form.elements.nickname.value.trim();
      if (!name) return tell("请填写昵称");
      localStorage.setItem("zl:nickname", name);
      if (!creating) {
        code = form.elements.code.value.trim().toUpperCase();
        if (!/^[A-Z2-9]{6}$/.test(code)) return tell("请输入六位房号");
        token = localStorage.getItem(storage + code) || "";
      }
      open(creating ? Number(form.elements.seats.value) : 0);
    };
  }
  async function open(n) {
    stop("正在连接车站…");
    try {
      const { io } = await import("/socket.io/socket.io.esm.min.js");
      socket = io("/clever", { autoConnect: false });
    } catch {
      tell("暂时连不上服务器，请刷新页面重试");
      main.inert = false;
      return;
    }
    socket.on("room", sync);
    socket.on("disconnect", () => {
      joined = false;
      stop("连接中断，正在恢复座位…");
    });
    socket.on("replaced", () => {
      socket.removeAllListeners();
      stop("这个座位已在另一页面打开，请关闭本页。");
    });
    socket.on("connect_error", () => stop("服务器连接失败，正在重试…"));
    socket.on("connect", () => {
      const op = token ? "resume" : creating ? "create" : "join";
      socket
        .timeout(9000)
        .emit("command", { op, id, n, name, code, token }, (err, r) => {
          if (err) {
            socket.disconnect().connect();
            return;
          }
          if (r.error) {
            socket.removeAllListeners();
            socket.disconnect();
            if (token) {
              localStorage.removeItem(storage + code);
              if (localStorage.cleverLastRoom === code)
                localStorage.removeItem("cleverLastRoom");
              token = "";
            }
            entry();
            tell(r.error);
            return;
          }
          code = r.code;
          seat = r.seat;
          token = r.token;
          localStorage.setItem(storage + code, token);
          localStorage.cleverLastRoom = code;
          history.replaceState(null, "", invite());
          joined = true;
          pending = false;
          view = null;
          sync(r);
        });
    });
    socket.connect();
  }
  try {
    name = localStorage.getItem("zl:nickname") || "";
    token = code && localStorage.getItem(storage + code);
    if (token) await open(0);
    else entry();
  } catch {
    report("联机需要浏览器允许保存座位，请开启本地存储");
  }
  addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload();
  });
}
