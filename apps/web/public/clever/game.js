import {
  names,
  colors,
  start,
  next,
  moves,
  play,
  player,
  layout,
  score,
  level,
  label,
  hint,
  edges,
} from "./engine.js";
import boards from "./data.js";
const $ = (x) => document.querySelector(x),
  main = $("main"),
  dlg = $("dialog"),
  key = "clever.adults.v1";
const titles = [
  "初代 · 经典",
  "初代 · 挑战 I",
  "二代 · 经典",
  "二代 · 挑战 I",
  "三代 · 经典",
  "三代 · 挑战 I",
  "四代 · 经典",
  "四代 · 挑战 I",
  "红狐 · Mixed",
];
const palette = {
  yellow: "#ffbf31",
  blue: "#369cfa",
  green: "#69d36b",
  orange: "#ff7e30",
  purple: "#b376f6",
  silver: "#bcd7ea",
  gray: "#a5adbd",
  turquoise: "#38ded3",
  brown: "#d58c56",
  pink: "#ff88ba",
  white: "#fff",
};
let net = null;
const query = new URLSearchParams(location.search);
const onlineMode = ["join", "room", "create"].some((k) => query.has(k));
let s,
  sel,
  options,
  muted = false,
  audio,
  fast = false,
  notice = "",
  last;
try {
  if (!onlineMode) s = JSON.parse(localStorage.getItem(key));
  muted = localStorage.cleverMute === "1";
  fast = localStorage.cleverFast === "1";
} catch {}
if (!document.querySelector('link[href="print.css"]')) {
  const theme = document.createElement("link");
  theme.rel = "stylesheet";
  theme.href = "./print.css";
  document.head.append(theme);
}
s ??= start(0, 1);
Object.assign(palette, {
  yellow: "#ffbb1d",
  blue: "#154caa",
  orange: "#fe692e",
  green: "#007d60",
  purple: "#83498f",
  turquoise: "#167477",
  pink: "#ee859c",
});
const css = (k) =>
  'style="--c:' +
  palette[k] +
  ";--fg:" +
  (["blue", "green", "purple", "turquoise"].includes(k)
    ? "#fff3d8"
    : "#172039") +
  '"';
const btn = (a, t, c = "") =>
  '<button data-a="' + a + '" class="' + c + '">' + t + "</button>";
function sound(win = false) {
  if (muted || !window.AudioContext) return;
  audio ??= new AudioContext();
  for (let i = 0; i < (win ? 3 : 1); i++) {
    let t = audio.currentTime + i * 0.077,
      o = audio.createOscillator(),
      v = audio.createGain();
    o.frequency.value = win ? 660 + i * 220 : 360;
    v.gain.setValueAtTime(0.055, t);
    v.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(v).connect(audio.destination);
    o.start(t);
    o.stop(t + 0.2);
  }
}
function modal(title, body, accept, fn) {
  dlg.innerHTML =
    "<h2>" +
    title +
    "</h2>" +
    body +
    "<footer>" +
    btn("close", accept ? "取消" : "知道了") +
    (accept ? btn("ok", accept, "gold") : "") +
    "</footer>";
  dlg.querySelector("[data-a=close]").onclick = () => dlg.close();
  if (accept)
    dlg.querySelector("[data-a=ok]").onclick = () => {
      dlg.close();
      fn();
    };
  if (!dlg.open) dlg.showModal();
}
function setup() {
  modal(
    "选择计分盘",
    '<label>版本<select id="edition">' +
      titles
        .map(
          (x, i) =>
            "<option " +
            (i === s.id ? "selected" : "") +
            ' value="' +
            i +
            '">' +
            x +
            "</option>",
        )
        .join("") +
      '</select></label><label>参与人数<select id="people">' +
      [1, 2, 3, 4]
        .map(
          (n) =>
            "<option " +
            (n === s.n ? "selected" : "") +
            ' value="' +
            n +
            '">' +
            (n === 1 ? "单人挑战" : n + " 人同屏") +
            "</option>",
        )
        .join("") +
      "</select></label><p>开始新局将覆盖本机当前进度。</p>",
    "开始新局",
    () => {
      s = start(+$("#edition").value, +$("#people").value);
      commit("", true);
    },
  );
}
function guide() {
  const challenge = s.id % 2;
  const areas = [
    [
      "同点任选一格。预印叉参与补齐行列。" +
        (challenge
          ? "行、列和两条斜线分别给分或奖励，主对角线给狐狸，另一条给 22 分。"
          : "横行领奖，整列计分，左上到右下齐全得额外骰。"),
      "蓝白之和决定落点，搭档已进盘也算。补齐行列领奖，按新打叉数计分。" +
        (challenge ? "两个 7 每次只划一个。" : ""),
      "从左往右达到格内门槛才能划。划了几格就把 1 到该格数相加。免费叉不受门槛限制。",
      "点数乘格内倍率后累加。" +
        (challenge ? "负号格倒扣。双色数字奖励在列出的两个数里选一个。" : ""),
      challenge
        ? "逐格递减，任何数字后都能写 6，写入的点数相加。"
        : "逐格递增，写过 6 可从任意数字重来。将实际写入的点数相加。",
    ],
    [
      "银骰任选一行。主掷时，因选银骰刚入盘的小骰也各划一次，按原色找行，银白任选。列满领奖，各行分别按叉数算分。" +
        (challenge ? "问号列可代替任意点数。" : ""),
      "第一次圈数，第二次打叉。圈满行列领奖，只数叉计分。预圈格可以直接打叉。",
      "从左向右写蓝白之和，每格" +
        (challenge ? "不小于" : "不大于") +
        "前值。按填入格数计分。",
      "每对左边减右边，先乘各自倍率。未配对不计分。" +
        (challenge ? "一对内可先写右边。" : "先写左边。"),
      "从左到右累加，点数达到下方门槛就领奖，不够也可写。",
    ],
    [
      "主掷按第几掷选行，银盘骰只写虚线格。竖向相邻两格领奖。每行 n 个叉得 n×(n+1) 分。" +
        (challenge ? "整列再加 3 分。" : ""),
      "按点选列，自选空格。已选槽或银盘中同组每多一颗同点骰，可多划一格。青底格填满行列领奖。" +
        (challenge ? "白格额外加 4 分。" : ""),
      "蓝白之和从中间 7 向两边扩展，遵循格内增减量。" +
        (challenge ? "任何一格都能重写 7。" : "本盘采用不能连续写 7 的解释。") +
        "两侧按长度计分，2 至 4 和 10 至 12 每个另加 " +
        (challenge ? 6 : 4) +
        " 分。",
      "向右找同点格，可跳过，不可回头。连续两格都划中才得中间奖励。按实际划格数计分。",
      "选择乘倍得分，或除二向上取整并领奖。" +
        (challenge
          ? "第 4、7、11 格强制写原值并得印刷分。"
          : "第 1 格必须减半。"),
    ],
    [
      "各行独立向右。顶行严格递增且点数不计分。其余按格内正负号计算，整列另加底分。",
      "蓝点定行、白点定列。行、列或斜线达到两格，结算对应边奖。" +
        (challenge ? "行或列达到三格再加 5 分，斜线除外。" : ""),
      "从左边起步，点数至少覆盖整块大小。之后只选共边相邻区域。每种灰度填满各得一狐，整列另加分。" +
        (challenge ? "黑格跳过，入口按经典盘左侧规则处理。" : ""),
      "上下两行独立向右走。下格领奖，上下齐了把和乘本列倍率。预印值不可覆盖。",
      "先取最后位置的里程分。2、4 另加对应分，3 追加一个 3，5 领奖，6 领奖再加 3。" +
        (challenge ? "写 1 立即得任选奖励，终局扣 5 分。" : ""),
    ],
    [
      "三行独立向右。顶行严格递减，中行扣分，下行加分。整列另加底分。",
      "蓝白相加。两个 7 任选一个。预印叉不计入新划格数，行列和主对角线领奖。",
      "每对左右任选先后，乘倍率后左减右，整对才得分。",
      "向右找同点格，不可回补。连续两格才得中间奖励，按划格数量计分。",
      "点数加银盘其余骰之和，必须超过前格。本次刚入盘的小骰不算。每格每满 5 点另加 1 分，最多加 4 分。免费奖励写前值加一。",
    ],
  ][s.id >> 1];
  const extra = [
    "",
    "↩ 回收只在下一掷前，能把银盘一颗拿回一起投。",
    "✧ 改点使用已解锁的数字或问号，仅改变自己的本次记录，入盘仍按原始点数。",
    "±1 抛光只调整银盘骰，可叠加，不循环。蓝白搭档在盘中也可调。" +
      (challenge ? "额外骰用完后，可消耗 3 个抛光立即使用额外骰。" : ""),
    "任选行动可解锁回收、抛光或改点。回收要在掷前，抛光调盘中骰，改点按 1、6、任选依次解锁。",
  ][s.id >> 1];
  return (
    '<div class="manual"><p>选一颗骰子，点圈出的格子，确认后落笔。点区域名可放大。白骰能代替任意颜色。</p>' +
    "<details open><summary>五区怎么填</summary>" +
    colors(s.id)
      .map(
        (k, i) =>
          "<p><b " + css(k) + ">" + names[k] + "区</b> " + areas[i] + "</p>",
      )
      .join("") +
    "</details>" +
    "<details><summary>回合与银盘</summary><p>每人每轮主掷一次，最多选三颗。严格小于所选骰原始点数的骰子进入银盘，其余重掷。第三次后剩余骰子全部入盘。</p><p>其他玩家依次从银盘各选一次，可以用同一骰。盘骰都不能填时才可改选已选槽。单人另掷六骰，最低三颗进盘，同点随机定序。</p></details>" +
    "<details><summary>行动与连锁</summary><p>↻ 由主掷玩家重掷当前整组。+1 可在正常选择结束后选任意实体骰，每颗本回合限额外选一次。彩色奖励格当场填，可以连锁，行动次数可以留到以后。</p><p>" +
    extra +
    "</p></details>" +
    "<details><summary>分数与胜负</summary><p>五区相加，每只狐狸再加一次最低区分。本站按公式保留负分。总分相同先比最高单区，仍相同则共享第一。挑战盘单人分档用经典盘作参考。</p></details></div>"
  );
}
const faceName = (d) => names[[...colors(s.id), "white"][d]] + s.dice[d];
function die(d) {
  const forecast =
    sel !== null &&
    sel !== undefined &&
    s.phase === "active" &&
    s.pool.includes(d) &&
    d !== sel;
  const transfer = forecast
    ? s.step === 2 || s.dice[d] < s.dice[sel]
      ? "toTray"
      : "keep"
    : "";
  let k = [...colors(s.id), "white"][d],
    v = s.dice[d],
    on = options.some((x) => x.d === d);
  return (
    "<button " +
    css(k) +
    ' data-a="d' +
    d +
    '" class="die ' +
    k +
    " " +
    transfer +
    " " +
    (sel === d ? "selected" : on ? "live" : "") +
    '" aria-label="' +
    faceName(d) +
    (transfer === "toTray"
      ? " 将入银盘"
      : transfer === "keep"
        ? " 留待重掷"
        : "") +
    '" aria-pressed="' +
    (sel === d) +
    '"><span>' +
    Array.from(
      { length: 9 },
      (_, i) =>
        '<i class="' +
        (["", "4", "08", "048", "0268", "02468", "023568"][v].includes(i)
          ? "pip"
          : "") +
        '"></i>',
    ).join("") +
    "</span><small>" +
    names[k] +
    "</small></button>"
  );
}
function badge(h) {
  if (!h) return "";
  const k = Object.keys(palette).find((k) => h.startsWith(names[k]));
  const value =
    {
      重掷: "↻",
      额外骰: "+1",
      回收: "↩",
      抛光: "±1",
      改点: "✧",
      任选行动: "✦",
      任选: "?",
      狐狸: "",
    }[h] ?? h.replace("黄+", "").replace("×", "").replace("1/", "/");
  return (
    '<span aria-label="' +
    h +
    '" title="' +
    h +
    '" class="badge ' +
    (h === "狐狸" ? "coin" : "") +
    '" style="--ink:' +
    (palette[k] || "#f6d58c") +
    '">' +
    value +
    "</span>"
  );
}
function captureDice() {
  return new Map(
    [...document.querySelectorAll(".die")].map((x) => [
      x.dataset.a,
      x.getBoundingClientRect(),
    ]),
  );
}
function settle(previous, rolling) {
  if (fast || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  document.querySelectorAll(".die").forEach((el, i) => {
    let a = previous.get(el.dataset.a),
      b = el.getBoundingClientRect();
    if (!a || !b.width) return;
    let x = a.left - b.left,
      y = a.top - b.top;
    if (Math.abs(x) + Math.abs(y) > 6 && !rolling)
      el.animate(
        [
          {
            transform:
              "translate(" +
              x +
              "px," +
              y +
              "px) scale(" +
              a.width / b.width +
              ")",
          },
          {
            transform:
              "translate(" +
              x * 0.45 +
              "px," +
              (y * 0.45 - 20) +
              "px) rotate(-16deg) scale(1.18)",
            offset: 0.5,
          },
          { transform: "none" },
        ],
        {
          duration: 420,
          delay: i * 25,
          easing: "cubic-bezier(.25,.75,.28,1)",
          fill: "backwards",
        },
      );
  });
}
function board(k, z) {
  let id = s.id,
    p = player(s),
    a = p.grid[k],
    b = boards[id][k],
    rows = layout(id, k),
    [right, bottom] = edges(id, k),
    w = Math.max(...rows.map((r) => r.length)),
    wide = w > 9;
  return (
    "<section " +
    css(k) +
    ' class="' +
    (wide ? "wide " : "") +
    (w > 13 ? "dense" : "") +
    (p.q.length && options.some((m) => m.k === k) ? " chain" : "") +
    '"><h3><button class="magnify" data-a="zoom:' +
    k +
    '" aria-label="放大' +
    names[k] +
    '区">' +
    names[k] +
    '区 <span aria-hidden="true">⤢</span></button><b>' +
    z +
    ' 分</b></h3><div class="matrix" style="--n:' +
    (w + Number(!!right.length)) +
    '">' +
    rows
      .map((row, r) => {
        return (
          row
            .map((x, i) => {
              if (x === null) return "<u></u>";
              let val = a[r][i],
                circ = id >> 1 === 1 && k === "yellow" && val === 1,
                mark = val !== 0;
              let cross =
                b.cells ||
                b.grid ||
                b.tintedMask ||
                b.regions ||
                b.rowValues ||
                b.values ||
                b.target_values ||
                b.columns ||
                b.threshold;
              let text = circ
                ? x
                : mark
                  ? cross
                    ? "×"
                    : k === "orange"
                      ? val
                      : Math.abs(val)
                  : x;
              if (
                k === "pink" &&
                id >> 1 === 2 &&
                b.forcedFullPlusEndScore?.[i + 1] &&
                !mark
              )
                text = "×1";
              if (k === "blue" && id >> 1 === 3 && !mark)
                text = r + 1 + "·" + (i + 1);
              let available = options.some(
                (m) =>
                  m.k === k &&
                  m.r === r &&
                  m.i === i &&
                  (sel == null || sel === m.d),
              );
              let shade =
                b.tintedMask?.[r][i] === "0"
                  ? " pale"
                  : b.greyColumnsByRow?.[r].includes(i + 1)
                    ? " dashed"
                    : b.regions
                      ? " tone" + b.rows[r][i]
                      : "";
              let h = hint(id, k, r, i);
              if (
                k === "pink" &&
                id >> 1 === 2 &&
                b.forcedFullPlusEndScore?.[i + 1]
              )
                h = "+" + b.forcedFullPlusEndScore[i + 1];
              return (
                '<button data-a="cell:' +
                k +
                ":" +
                r +
                ":" +
                i +
                '" class="cell ' +
                (circ ? "circle" : mark ? "done" : "") +
                (available ? " legal" : "") +
                shade +
                (last === k + r + "-" + i ? " stamp" : "") +
                '">' +
                text +
                (h ? "<small>" + badge(h) + "</small>" : "") +
                "</button>"
              );
            })
            .join("") +
          (right.length ? "<em>" + badge(label(right[r])) + "</em>" : "")
        );
      })
      .join("") +
    bottom.map((x) => "<em>" + badge(label(x)) + "</em>").join("") +
    "</div></section>"
  );
}
const narrow = matchMedia("(max-width:759px)");
narrow.addEventListener("change", () => {
  if (s.id >> 1 === 3) {
    last = null;
    render();
  }
});
function render(rolling = false, animateMove = false) {
  const greyScroll = $(".dense .matrix")?.scrollLeft || 0;
  const previous = captureDice();
  let p = player(s),
    q = p.q[0],
    sc = score(s),
    cs = colors(s.id),
    phase = s.phase;
  options = net && net.seat !== s.who ? [] : moves(s);
  document.body.className = fast ? "fast" : "";
  let status = q
    ? "领取 · " + label(q.split(".")[0])
    : {
        active: "第 " + (s.step + 1) + " 掷",
        roll: "准备再掷",
        passive: "银盘选骰",
        extra: "额外行动",
        end: "终局结算",
      }[phase];
  let help = q
    ? "选择亮起的奖励格"
    : phase === "roll"
      ? s.dice.length
        ? "仅重掷剩余骰子"
        : "轮初奖励已结清"
      : phase === "extra"
        ? "点骰子使用额外行动"
        : sel != null
          ? "选择亮起的落点"
          : "点骰子或直接点亮格";
  if (!options.length && phase !== "roll")
    help = q
      ? "奖励没有合法目标"
      : phase === "extra"
        ? "本次行动已完成"
        : "没有可填位置";
  if (q && options.length) notice = "";
  let actions = q
    ? q === "mixed"
      ? options.map((m) => btn("mix" + m.action, names[m.action])).join("")
      : ""
    : (phase === "active" && p.stock.reroll
        ? btn("reroll", "重掷 ×" + p.stock.reroll)
        : "") +
      (phase === "roll" && p.stock.return
        ? s.tray.map((d) => btn("back" + d, "回收" + faceName(d))).join("")
        : "");
  let go = q
    ? "略过无效奖励"
    : phase === "roll" && s.pool.length
      ? s.dice.length
        ? "掷剩余骰"
        : "开始掷骰"
      : phase === "extra"
        ? s.n === 1 && !s.solo
          ? "进入被动"
          : "结束行动"
        : phase === "roll"
          ? "结束主掷"
          : "放弃本次";
  if (sel != null && listBlue(sel) && !q) {
    let blue = cs.indexOf("blue");
    notice =
      "蓝 " +
      s.dice[blue] +
      " ＋ 白 " +
      s.dice[5] +
      " ＝ " +
      (s.dice[blue] + s.dice[5]);
  }
  function listBlue(d) {
    return (
      s.id >> 1 !== 3 &&
      options.some(
        (m) => m.d === d && m.k === "blue" && !m.cost && m.j === -1,
      ) &&
      d !== 5
    );
  }
  let top =
    '<header><a href="station.html" aria-label="返回选桌">‹</a><i class="fox"></i><strong>聪明绝顶</strong>' +
    (net ? btn("standings", "比分") : btn("setup", titles[s.id] + " ▾")) +
    btn("help", "玩法") +
    btn("settings", "⚙") +
    "</header>";
  if (phase === "end") {
    document.querySelectorAll(".spark").forEach((el) => el.remove());
    let ranks = s.people
      .map((p, i) => ({ ...score(s, p), i }))
      .sort(
        (a, b) =>
          b.total - a.total || Math.max(...b.areas) - Math.max(...a.areas),
      );
    const winners = ranks.filter(
      (x) =>
        x.total === ranks[0].total &&
        Math.max(...x.areas) === Math.max(...ranks[0].areas),
    );
    main.innerHTML =
      top +
      `<article class="arrival">
      <div class="finishArt"><div>狐狸快车　/　终点站</div></div>
      <div class="receipt"><div class="serial">${titles[s.id]}　·　${s.max} 轮<span>FX 0${(s.id >> 1) + 1}</span></div>
      <h1>终局结算</h1>
      ${s.n === 1 ? '<p class="level">' + level(s.id, ranks[0].total) + "</p>" : ""}
      ${ranks
        .map((x, order) => {
          const won = winners.includes(x);
          const low = Math.min(...x.areas);
          const least = cs
            .filter((k, i) => x.areas[i] === low)
            .map((k) => names[k])
            .join("、");
          return `<div class="result" style="--delay:${order * 100}ms">
        <div class="totalLine"><b>${s.n === 1 ? "单人挑战" : (won ? (winners.length > 1 ? "并列第一 · " : "胜者 · ") : "") + (net ? net.data.players[x.i].name : "玩家 " + (x.i + 1))}</b><strong>${x.total} 分</strong></div>
        <div class="values">${cs.map((k, i) => `<span ${css(k)}>${names[k]}区<b>${x.areas[i]}</b></span>`).join("")}</div>
        <div class="foxMath"><i class="coin"></i> 狐狸 ${s.people[x.i].fox} × ${least}区 ${low} = ${x.fox} 分</div>
        </div>`;
        })
        .join("")}
      <footer><a href="station.html">返回选桌</a>${net ? (net.seat === 0 ? btn("rematch", "再来一局", "gold") : "等待房主再开") : btn("setup", "再来一局", "gold")}</footer></div></article>`;
    return;
  }
  const slots = [0, 1, 2]
    .map((i) => {
      let d = s.taken.find((d) => s.slots[d] === i);
      return (
        '<div class="slot">' +
        (d == null ? ["Ⅰ", "Ⅱ", "Ⅲ"][i] : die(d)) +
        "</div>"
      );
    })
    .join("");
  const stock = Object.entries(p.stock)
    .map(
      ([k, v]) =>
        "<b>" +
        badge(names[k]) +
        " " +
        (k === "joker" ? p.jokers.join("/") || 0 : v) +
        "</b>",
    )
    .join("");
  const primary =
    !q || !options.length
      ? btn(
          "go",
          go,
          phase === "roll" || phase === "extra" || !options.length
            ? "gold"
            : "",
        )
      : "";
  main.innerHTML =
    top +
    `
  <div class="score"><span>第 <b>${s.round}</b> / ${s.max} 轮</span><span>${s.n === 1 ? "单人" : "玩家 " + (s.who + 1) + " / " + s.n}</span>
  <div class="stock">${stock}</div><span class="tally"><i class="coin"></i> × ${p.fox}</span><strong>${sc.total}<small> 分</small></strong></div>
  <div class="table">
    <aside>
    <div class="felt">
      <h4>${status}</h4>
      <div class="dice ${rolling ? "rolling" : ""}">${!s.dice.length ? "<span>轮初奖励 · 尚未掷骰</span>" : s.pool.map(die).join("") || "<span>本掷已结束</span>"}</div>
      <div class="rack"><div class="slots">${slots}</div>
      <div class="tray"><div class="plate"></div><div class="stored">${s.tray.map(die).join("")}</div>${s.tray.length ? "" : "<b>银盘</b>"}</div></div>
    </div>
    <div class="controls"><div role="status">${notice || help}</div>${actions}${primary}</div>
    </aside>
    <div class="sheet edition${s.id >> 1}">${cs.map((k, i) => board(k, sc.areas[i])).join("")}</div>
  </div>`;
  if (s.id >> 1 === 3) {
    if (narrow.matches) $(".edition3 section").append($(".rack"));
    else
      $(".edition3 section").insertAdjacentHTML(
        "beforeend",
        '<div class="diagram">首行递增 · 满列得分<br>蓝骰定行　白骰定列</div>',
      );
    $(".dense .matrix").scrollLeft = greyScroll;
    if (sel != null || q) {
      let node = $(".dense .legal");
      if (node) {
        let parent = node.parentElement;
        parent.scrollLeft +=
          node.getBoundingClientRect().left -
          parent.getBoundingClientRect().left -
          10;
      }
    }
  }
  if (sel != null && phase === "active") {
    const count = main.querySelectorAll(".toTray").length;
    const kept = main.querySelectorAll(".keep").length;
    $(".felt h4").innerHTML =
      '<span class="dropKey">↓ 银盘 ' +
      count +
      "</span>　<span>↻ 重掷 " +
      kept +
      "</span>";
  }
  if (q && options.length && q !== "mixed") {
    $(".controls [role=status]").textContent =
      "奖励落笔 · " +
      label(q.split(".")[0]) +
      (p.q.length > 1 ? "　还有 " + (p.q.length - 1) + " 项" : "");
  }
  if (net) {
    main.classList.toggle("waiting", s.who !== net.seat);
    const who = net.data.players[s.who].name;
    if (s.who !== net.seat) {
      $(".controls").innerHTML =
        '<div role="status">正在看 ' +
        who +
        " 的计分盘</div>" +
        btn("mine", "我的盘");
    } else {
      $(".score span:nth-child(2)").textContent = "轮到你了";
    }
  }
  if (animateMove) settle(previous, rolling);
}
function commit(msg, rolling = false) {
  if (rolling && !muted && window.AudioContext) {
    audio ??= new AudioContext();
    for (let i = 0; i < 9; i++) {
      let t = audio.currentTime + 0.035 + i * 0.043;
      let src = audio.createBufferSource(),
        buf = audio.createBuffer(1, 1200, audio.sampleRate);
      let channel = buf.getChannelData(0);
      for (let j = 0; j < channel.length; j++)
        channel[j] = (Math.random() - 0.5) * Math.exp(-j / 180);
      src.buffer = buf;
      let filter = audio.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 850 + Math.random() * 1800;
      src.connect(filter).connect(audio.destination);
      src.start(t);
    }
  }
  sel = null;
  notice = msg;
  try {
    if (!onlineMode) localStorage.setItem(key, JSON.stringify(s));
  } catch {
    notice = "本机无法保存进度";
  }
  sound(!!player(s).q.length || s.phase === "end");
  render(rolling, true);
  if (innerWidth < 760 && s.phase === "end") scrollTo(0, 0);
}
function describe(m) {
  let p = player(s),
    mod =
      m.j >= 0
        ? " · 改点 " + p.jokers[m.j]
        : m.cost
          ? " · 抛光 ×" + m.cost
          : "";
  let printed = layout(s.id, m.k)[m.r][m.i];
  let action = m.cells
    ? "整片 " + m.cells.length + " 格"
    : s.id >> 1 === 1 && m.k === "yellow"
      ? m.mark === 1
        ? "圈选"
        : "打叉"
      : m.k === "pink" && m.mark < 0
        ? "半值 " + Math.abs(m.mark)
        : m.mark === 1 &&
            ["yellow", "blue", "gray", "brown", "silver", "turquoise"].includes(
              m.k,
            )
          ? "标记 " + printed
          : "写入 " + m.mark;
  if (m.d < 0 && s.id >> 1 === 0 && m.k === "green") action = "免费划格";
  let price =
    !p.q.length && s.phase === "extra"
      ? p.stock.extra
        ? " · 额外骰 −1"
        : " · 抛光 −3"
      : "";
  return (
    (m.d < 0 ? "奖励" : faceName(m.d)) +
    " → " +
    names[m.k] +
    "区 " +
    (m.r + 1) +
    "行" +
    (m.i + 1) +
    "列" +
    (m.k === "pink" && s.id >> 1 === 2 && m.mark < 0 ? " 半值领奖" : "") +
    " · " +
    action +
    mod +
    price
  );
}
function preview(m) {
  let copy = structuredClone(s),
    p = player(s),
    before = score(s);
  play(copy, m);
  let after = score(copy, copy.people[s.who]),
    np = copy.people[s.who],
    tray = copy.tray.filter((d) => !s.tray.includes(d));
  let gains = Object.keys(np.earned)
    .filter((k) => np.earned[k] > (p.earned[k] || 0))
    .map(label);
  if (np.fox > p.fox) gains.push("狐狸");
  let text =
    "<p>" +
    describe(m) +
    "</p><h2>" +
    before.total +
    " → " +
    after.total +
    " 分</h2>";
  if (m.k === "blue" && m.d >= 0 && s.id >> 1 !== 3)
    text += "<p>蓝白合计 " + m.v + "</p>";
  if (m.d >= 0)
    text =
      '<div class="proof">' +
      die(m.d).replace("<button ", "<div ").replace("</button>", "</div>") +
      "<div>" +
      text +
      "</div></div>";
  if (tray.length)
    text +=
      "<p>进入银盘　" +
      tray
        .map(
          (d) =>
            '<span class="chip" ' +
            css([...colors(s.id), "white"][d]) +
            ">" +
            faceName(d) +
            "</span>",
        )
        .join(" ") +
      "</p>";
  if (copy.phase === "roll" && copy.dice.length)
    text += "<p>待掷　" + copy.pool.map(faceName).join("、") + "</p>";
  if (gains.length || np.q.length)
    text +=
      "<p>奖励　" +
      gains.concat(np.q.map((x) => label(x.split(".")[0]))).join("、") +
      "</p>";
  modal("确认落笔", text, "落笔", () => {
    if (net) return sendMove(m);
    const previousSeat = s.who;
    s = copy;
    last = m.k + m.r + "-" + m.i;
    commit(gains.length ? "获得 " + gains.join("、") : "");
    if (s.who !== previousSeat) return;
    let delta = after.total - before.total;
    if (!fast) {
      if (
        (delta || np.q.length || gains.length) &&
        !matchMedia("(prefers-reduced-motion:reduce)").matches
      ) {
        let target = $(".stamp");
        let rect = target.getBoundingClientRect();
        for (let i = 0; i < 14; i++) {
          let node = document.createElement("i");
          node.className = "spark";
          node.style.left = rect.left + rect.width / 2 + "px";
          node.style.top = rect.top + rect.height / 2 + "px";
          document.body.append(node);
          let angle = i * 2.4,
            rad = 28 + i * 3;
          node.animate(
            [
              { transform: "scale(0)", opacity: 0 },
              { opacity: 1, offset: 0.18 },
              {
                transform:
                  "translate(" +
                  Math.cos(angle) * rad +
                  "px," +
                  (Math.sin(angle) * rad - 20) +
                  "px) scale(1.5)",
                opacity: 0,
              },
            ],
            { duration: 580 + i * 23, easing: "ease-out" },
          ).onfinish = () => node.remove();
        }
      }
      const line = $(".controls [role=status]");
      const previous = line.textContent;
      const change = delta ? (delta > 0 ? "+" : "") + delta + " 分" : "已落笔";
      line.textContent =
        names[m.k] +
        "区 " +
        change +
        (np.q.length
          ? " → " + label(np.q[0].split(".")[0]) + "奖励"
          : gains.length
            ? " · " + gains.join("、")
            : "");
      line.classList.add("scored");
      setTimeout(() => {
        line.textContent = previous;
        line.classList.remove("scored");
      }, 1500);
    }
    if (innerWidth < 760 && scrollY > 250 && !player(s).q.length)
      setTimeout(() => {
        if (!dlg.open)
          scrollTo({ top: 0, behavior: fast ? "instant" : "smooth" });
      }, 360);
  });
}
function choose(list) {
  if (list.length === 1) return preview(list[0]);
  if (!list.length) {
    notice = "此处不能落笔，请选亮格";
    render();
    return;
  }
  modal("选择用法", list.map((m, i) => btn("pick" + i, describe(m))).join(""));
  dlg
    .querySelectorAll("[data-a^=pick]")
    .forEach((el, i) => (el.onclick = () => preview(list[i])));
}
main.onclick = (e) => {
  let a = e.target.closest("button")?.dataset.a;
  if (!a) return;
  if (net) {
    if (a === "rematch")
      return modal(
        "同桌再来一局？",
        "<p>所有玩家将重新开局。</p>",
        "开局",
        () => net.send("start"),
      );
    if (a === "standings")
      return modal(
        titles[s.id],
        net.data.players
          .map((user, i) => {
            const current = score(s, s.people[i]);
            return (
              "<p>" +
              user.name +
              "　" +
              current.total +
              ' 分</p><div class="values">' +
              colors(s.id)
                .map(
                  (k, j) =>
                    "<span " +
                    css(k) +
                    ">" +
                    names[k] +
                    "<b>" +
                    current.areas[j] +
                    "</b></span>",
                )
                .join("") +
              "</div>"
            );
          })
          .join(""),
      );
    if (a === "mine") {
      const who = s.who;
      s.who = net.seat;
      try {
        modal(
          "我的计分盘",
          '<div class="sheet edition' +
            (s.id >> 1) +
            '">' +
            colors(s.id)
              .map((k, i) => board(k, score(s).areas[i]))
              .join("") +
            "</div>",
        );
      } finally {
        s.who = who;
      }
      return;
    }
    if (!net.active && !["help", "settings", "sound", "fast"].includes(a))
      return;
  }
  last = null;
  notice = "";
  if (a.startsWith("zoom:")) {
    const k = a.slice(5),
      index = colors(s.id).indexOf(k);
    const panel = document.querySelectorAll(".sheet section")[index];
    const matrix = panel.querySelector(".matrix").cloneNode(true);
    modal(
      names[k] + "区　" + score(s).areas[index] + " 分",
      '<div class="enlarged sheet"><section ' +
        css(k) +
        ">" +
        matrix.outerHTML +
        "</section></div><p>轻点圈出的格子预览落笔。</p>",
    );
    const large = dlg.querySelector(".matrix");
    large.querySelectorAll(".cell").forEach((el) => {
      el.disabled = !el.classList.contains("legal");
      el.onclick = () => {
        dlg.close();
        main.onclick({ target: el });
      };
    });
    large.scrollLeft = panel.querySelector(".matrix").scrollLeft;
    const active = large.querySelector(".legal");
    if (active) active.scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }
  if (a === "settings") {
    modal(
      "对局设置",
      btn("sound", muted ? "音效已关" : "音效已开") +
        btn("fast", fast ? "快速模式" : "完整动效") +
        (net
          ? "<p>点击房号复制邀请链接。断线后用原浏览器回到房间。房主可在结算后再开一局。</p>"
          : "<p>对局自动保存。点击顶栏版本可换盘和调整人数。</p>"),
    );
    dlg.querySelectorAll("[data-a=sound],[data-a=fast]").forEach(
      (el) =>
        (el.onclick = () => {
          dlg.close();
          main.onclick({ target: el });
        }),
    );
    return;
  }
  if (a === "setup") return setup();
  if (a === "help") return modal("玩法 · " + titles[s.id], guide());
  if (a === "sound" || a === "fast") {
    if (a === "sound") muted = !muted;
    else fast = !fast;
    try {
      localStorage.cleverMute = +muted;
      localStorage.cleverFast = +fast;
    } catch {}
    sound();
    render();
    return;
  }
  if (a.startsWith("mix")) {
    let m = options.find((x) => x.action === a.slice(3));
    return modal("解锁" + names[m.action] + "？", "", "解锁", () => {
      if (net) return sendMove(m);
      play(s, m);
      commit("");
    });
  }
  if (a[0] === "d") {
    let d = +a.slice(1),
      list = options.filter((m) => m.d === d);
    sel = sel === d || !list.length ? null : d;
    if (!list.length)
      notice = player(s).q.length ? "请先领取奖励" : "当前不能使用这颗骰子";
    else if (sel != null)
      notice =
        faceName(d) +
        " · 可填 " +
        [...new Set(list.map((m) => names[m.k]))].join("、") +
        "区";
    sound();
    render();
    return;
  }
  if (a.startsWith("cell:")) {
    let [, k, r, i] = a.split(":");
    return choose(
      options.filter(
        (m) =>
          m.k === k && m.r == r && m.i == i && (sel == null || sel === m.d),
      ),
    );
  }
  let back = a.startsWith("back"),
    reroll = a === "reroll",
    roll = s.phase === "roll" && s.pool.length && !back && !player(s).q.length;
  let run = () => {
    if (net)
      return net.send(back ? "return" : reroll ? "reroll" : "next", {
        d: +a.slice(4),
      });
    next(s, back ? "return" : a, +a.slice(4));
    commit(
      "",
      !!roll ||
        reroll ||
        (s.solo && s.phase === "passive") ||
        (s.phase === "active" && s.step === 0),
    );
  };
  if (reroll || back || (options.length && !roll))
    return modal(
      e.target.textContent + "？",
      "<p>" +
        (reroll
          ? "消耗一次重掷，重新投掷所有待选骰。"
          : back
            ? "消耗一次回收，加入下一掷。"
            : s.phase === "extra"
              ? "还有可用的额外行动，本次机会将结束。"
              : "仍有合法落点，放弃将失去这次选择。") +
        "</p>",
      "确认",
      run,
    );
  run();
};
window.render_game_to_text = () =>
  JSON.stringify({ state: s, score: score(s), choices: options.length });
function sendMove(m) {
  const index = options.indexOf(m);
  if (index >= 0) net.send("play", { index });
}
if (onlineMode) {
  main.textContent = "正在进站…";
  import("./online.js")
    .then(({ connectRoom }) =>
      connectRoom(
        titles,
        (state, room, rolling) => {
          if (dlg.open) dlg.close();
          const prior = net ? s : null;
          net = room;
          s = state;
          last = null;
          sel = null;
          notice = "";
          if (
            prior &&
            prior.who === s.who &&
            prior.phase !== "end" &&
            state.phase !== "end"
          ) {
            const changed = colors(s.id).find(
              (k) =>
                JSON.stringify(player(s).grid[k]) !==
                JSON.stringify(player(prior).grid[k]),
            );
            if (changed) {
              const r = player(s).grid[changed].findIndex((row, i) =>
                row.some((v, j) => v !== player(prior).grid[changed][i][j]),
              );
              const i = player(s).grid[changed][r].findIndex(
                (v, j) => v !== player(prior).grid[changed][r][j],
              );
              last = changed + r + "-" + i;
              const gain = score(s).total - score(prior).total;
              if (gain)
                notice =
                  names[changed] + "区 " + (gain > 0 ? "+" : "") + gain + " 分";
            }
          }
          main.classList.remove("waiting");
          sound(!!player(s).q.length || s.phase === "end");
          render(rolling, true);
        },
        (message) => (main.textContent = message),
      ),
    )
    .catch(() => {
      main.textContent = "无法连接，请刷新页面重试";
    });
} else render(true);
