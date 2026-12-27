let N=5,HOLD=1,NAMES=[],G;const       $ = (s) => document.querySelector(s),
      T = $("#t");
    const art = (d) => `<img alt="" src="${d}">`;
    /* 排版：一切按容器大小算。座位从自己左手边开始顺时针绕一圈 */
    const RING = {
      1: [[0.5, 0]],
      2: [
        [0, 0.1],
        [1, 0.1],
      ],
      3: [
        [0, 0.42],
        [0.5, 0],
        [1, 0.42],
      ],
      4: [
        [0, 0.5],
        [0.1, 0],
        [0.9, 0],
        [1, 0.5],
      ],
      5: [
        [0, 0.6],
        [0, 0.08],
        [0.5, 0],
        [1, 0.08],
        [1, 0.6],
      ],
      6: [
        [0, 0.9],
        [0, 0.45],
        [0.1, 0],
        [0.9, 0],
        [1, 0.45],
        [1, 0.9],
      ],
      7: [
        [0, 0.92],
        [0, 0.46],
        [0, 0.01],
        [0.5, 0],
        [1, 0.01],
        [1, 0.46],
        [1, 0.92],
      ],
    };
    let L;
    function layout() {
      const W = T.clientWidth,
        H = T.clientHeight,
        wide = W > H * 1.15 && (H < 520 || W >= 1120),
        typing = !wide && H < 560 && G.mode == "write";
      T.classList.toggle("typing", typing);
      L = { W, H, wide, typing, s: [], seat: [] };
      const short = H < 520,
        pad = 10;
      if (!wide) {
        $("header b").style.visibility = "";
        const foot = typing ? 70 : H < 700 ? 214 : Math.max(204, Math.min(222, H * 0.262)),
          ax = 36,
          top = 48 + 38,
          bot = H - foot - 74;
        L.k = W < 380 || H < 700 ? 0.29 : 0.33;
        L.c = [
          W / 2,
          typing
            ? 48 + (H - 48 - 96) * 0.36
            : top +
              (bot + 36 - top) * (N > 4 ? 0.52 : 0.5) +
              (N == 4 || N == 5 || N == 7 ? 0 : 0),
        ];
        L.ck = Math.max(
          0.84,
          Math.min(1.12, (W - 228) / 146, (H - foot - 130) / 250),
        );
        if (typing) L.ck = Math.min(0.95, (H - 230) / 190);
        L.s[0] = [42, H - foot + 34];
        for (let i = 1; i < N; i++) {
          const [x, y] = RING[N - 1][i - 1];
          L.s[i] = [
            ax + x * (W - 2 * ax) - (x == 0.5 ? 24 : 0),
            top + y * (bot - top),
          ];
        }
        L.p = { left: 14, right: 14, bottom: typing ? 10 : 14 };
        L.shop = [W - 50, H - foot + 30, 0.44];
        L.mk = HOLD === 3 ? 0.35 : 0.42;
        L.tagy = L.c[1] + 90 * L.ck - 26;
      } else {
        const R = short ? 290 : 0,
          cx = (W - R) / 2,
          cy = short ? H * 0.45 : H * 0.44,
          rx = Math.min(cx - 80, 540),
          ry = H * 0.3;
        L.k = short ? 0.29 : 0.56;
        L.ck = short ? 0.66 : 1.22;
        L.c = [cx + (short ? 0 : 0), cy - (short ? 4 : 0)];
        $("header b").style.visibility = short && N > 5 ? "hidden" : "";
        L.s[0] = [cx - (short ? 40 : 60), H - (short ? 78 : 112)];
        for (let i = 1; i < N; i++) {
          if (short) {
            const [x, y] = RING[N - 1][i - 1];
            L.s[i] = [
              44 + x * (W - R - 88),
              40 + y * (H - 150) - (x == 0.5 ? 4 : 0),
            ];
            continue;
          }
          const a = Math.PI / 2 + (i / N) * Math.PI * 2;
          let x = Math.cos(a),
            y = Math.sin(a);
          L.s[i] = [
            cx + Math.sign(x) * Math.abs(x) ** 0.8 * rx,
            cy + (short ? 6 : 0) + y * ry * 1.08,
          ];
        }
        L.p = short
          ? { right: 14, width: 276, bottom: 14 }
          : {
              left: cx + 200 + (HOLD - 1) * 64,
              width: Math.min(390, W - cx - 224 - (HOLD - 1) * 64),
              bottom: 34,
            };
        L.shop = short
          ? [W - 60, 86, 0.44]
          : [cx - Math.min(250, W * 0.18), cy - 6, 0.72];
        L.mk = short ? 0.4 : 0.72;
        L.tagy = L.c[1] + 90 * L.ck - (short ? 30 : 30);
      }
      const mir = (s) => (s && L.s[s][0] > L.c[0] + 20 ? -1 : 1);
      L.hold = (s, i) => {
        const k = s ? L.k : L.mk,
          [x, y] = L.s[s];
        if (s && HOLD > 1 && (!wide || short)) {
          const step = HOLD === 3 ? 32 : 40;
          return [
            x + mir(s) * 49,
            y - 13 + i * step,
            HOLD === 3 ? 0.185 : 0.225,
          ];
        }
        return [
          x +
            mir(s) *
              ((s ? (L.wide || W < 380 ? 50 : 54) : 78) * (L.wide && !short ? (s ? 2.12 : 1.57) : 1) +
                i *
                  (s
                    ? L.wide && !short
                      ? 30
                      : 12
                    : short
                      ? 52
                      : L.wide
                        ? 66
                        : 54)),
          y - (s ? 2 : 0),
          k,
        ];
      };
      L.pen = (s, i) => {
        const [x, y] = L.s[s];
        const big = L.wide && !short;
        const z = big ? 1.45 : 1;
        return [x + (i - 1) * 22 * z, y + (big ? 92 : s ? 60 : 62), 0.135 * z];
      };
    }
    const angle = (s, d, a) => {
      const t = (s + d + N) % N,
        b = t == s ? [a[0], a[1] - 9] : L.s[t];
      return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    };
    function put(c, x, y, k, z, up, ow) {
      const e = c.el;
      if (!e) return;
      e.style.transform = `translate(${x}px,${y}px) scale(${k})`;
      e.style.zIndex = z;
      e.classList.toggle("down", !up);
      e.style.visibility = "";
      if (ow != null && !up && c.dir) {
        const r = e.querySelector(".bk img");
        r.style.transform = `rotate(${angle(ow, c.dir, [x, y])}deg)`;
      }
    }
    function draw() {
      layout();
      const sh = $("#seats");
      if (sh.children.length != N)
        sh.innerHTML = NAMES.slice(0, N)
          .map(
            (n, i) =>
              `<div class="seat"><div class="hat">${art(A.hats[seat(i)])}</div><div class="name">${n}</div>${'<div class="slot"></div>'.repeat(3)}</div>`,
          )
          .join("");
      const act =
          G.mode == "offer"
            ? G.to
            : G.mode == "write" || G.mode == "show"
              ? G.from
              : -1,
        big = L.wide && L.H >= 520;
      [...sh.children].forEach((e, i) => {
        const [x, y] = L.s[i];
        e.style.transform = `translate(${x}px,${y}px)`;
        e.style.display = L.typing ? "none" : "";
        e.classList.toggle("live", i == act);
        const h = e.children[0];
        h.style.width = h.style.height = (big ? 100 : i ? 58 : 62) + "px";
        e.children[1].style.top = (big ? 48 : i ? 28 : 31) + "px";
        e.children[1].style.fontSize = big ? "16px" : "";
        for (let j = 0; j < 3; j++) {
          const p = L.pen(i, j),
            q = e.children[2 + j];
          q.style.left = p[0] - x - p[2] * 72 + "px";
          q.style.top = p[1] - y - p[2] * 90 + "px";
          q.style.width = p[2] * 144 + "px";
          q.style.height = p[2] * 180 + "px";
        }
        G.hold[i].forEach((c, j) => {
          const h = L.hold(i, j);
          put(c, L.typing ? -200 : h[0], h[1], h[2], 15 - j, c.up, i);
        });
        G.pen[i].forEach((c, j) => {
          const p = L.pen(i, j);
          put(c, L.typing ? -200 : p[0], p[1], p[2], 8, true);
        });
      });
      G.shop.forEach((c, i) => {
        put(c, ...L.shop, 3, true);
        if (L.typing) c.el.style.visibility = "hidden";
      });
      const d = $(".deck");
      d.style.transform = `translate(${L.shop[0]}px,${L.shop[1]}px) scale(${L.shop[2]})`;
      d.style.display = L.typing ? "none" : "";
      const cp = $(".cap");
      cp.textContent = "礼物店 " + G.count;
      cp.style.left = L.shop[0] + "px";
      cp.style.top = L.shop[1] + 100 * L.shop[2] + 14 * L.shop[2] + 4 + "px";
      cp.style.display = L.typing ? "none" : "";
      if (G.fly)
        put(
          G.fly,
          L.c[0],
          L.c[1],
          L.ck * (G.mode == "show" && L.W >= 440 ? 1.12 : 1),
          40,
          G.fly.up,
          G.from,
        );
      const t = $("#tag");
      t.style.left = L.c[0] + "px";
      t.style.top = L.tagy + "px";
      const y = $("#say");
      // 揭晓的字：横屏放右边操作区上面；竖屏正上方坐着人时压住牌的白边，不盖那个人的名字和牌
      const side = L.wide && L.H < 520,
        crowded = N % 2 == 0 && (big || (!L.wide && L.H < 700));
      y.style.fontSize = L.W < 380 && HOLD > 1 ? Math.max(14, Math.min(21, Math.floor((N > 4 ? 84 : 110) / (Array.from(y.textContent).length || 1)))) + "px" : "";
      y.style.left = (side ? L.W - 152 : L.c[0]) + "px";
      y.style.top = (side ? L.H - 126 : L.c[1] - 90 * L.ck + (crowded ? (big ? -1 : 18) : big ? -36 : L.W < 380 && HOLD > 1 ? -18 : -28)) + "px";
      const p = $("#p");
      p.style.cssText = "";
      for (const k in L.p) p.style[k] = L.p[k] + "px";
    }
    const status = (a, b = "") =>
      ($("#p").innerHTML =
        `<div class="st">${a}</div>${b ? `<div class="su">${b}</div>` : ""}`);
    const nm = (i) => NAMES[i];
    function tag() {
      const t = $("#tag");
      t.innerHTML = `<small>${nm(G.from)}送给${nm(G.to)}</small><strong></strong>`;
      t.lastChild.textContent = G.say;
      const n = G.say.length;
      t.lastChild.style.fontSize =
        (n < 4 ? 31 : n < 6 ? 25 : n < 9 ? 18 : 14) + "px";
      t.className = "on";
    }
    const menu = $("#menu");
    let limit = true,
      ctx,
      muted = false;
    function sound(i) {
      if (muted) return;
      try {
        ctx ??= new AudioContext();
        ctx.resume().catch(() => {});
        const t = [0.24, 0.12, 0.38, 0.17, 0.34, 0.27, 0.21, 0.28][i];
        const buffer = ctx.createBuffer(
            1,
            Math.ceil(t * ctx.sampleRate),
            ctx.sampleRate,
          ),
          a = buffer.getChannelData(0);
        let z = 0;
        for (let j = 0; j < a.length; j++) {
          const x = j / a.length;
          z +=
            [0.8, 0.14, 0.62, 0.45, 0.72, 0.18, 0.05, 0.11][i] *
            (Math.random() * 2 - 1 - z);
          a[j] =
            z *
            (1 - x) ** 2 *
            (i === 2 ? 0.3 + Math.abs(Math.sin(x * 32)) : 0.6) *
            (i === 6 ? 3 : 1);
        }
        const node = ctx.createBufferSource();
        node.buffer = buffer;
        node.connect(ctx.destination);
        node.start();
      } catch {}
    }
    function volume() {
      $("#mute").textContent = muted ? "声音关" : "声音开";
    }
    volume();
    $("#mute").onclick = () => {
      muted = !muted;
      try{localStorage.mzQuiet=+muted}catch{}
      volume();
      sound(1);
    };
    $("#br").onclick = () => ($("#rules").className = "on");
    $("#bx").onclick = () => ($("#rules").className = "");
    function resize() {
      T.style.height = (window.visualViewport?.height || innerHeight) + "px";
      T.style.top = (window.visualViewport?.offsetTop || 0) + "px";
      if (G) draw();
    }
    window.visualViewport?.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("scroll", resize);
    addEventListener("resize", resize);

    $("#prints").innerHTML = [
      ["礼帽", -5, 58, 300, -16],
      ["雨伞", 80, -6, 330, 14],
      ["剪刀", 78, 62, 300, 24],
      ["茶杯", -4, -4, 260, 12],
    ]
      .map(
        ([k, x, y, s, r]) =>
          `<div class="print" style="left:${x}%;top:${y}%;width:${s}px;transform:rotate(${r}deg)">${art(A.pics[k])}</div>`,
      )
      .join("");

