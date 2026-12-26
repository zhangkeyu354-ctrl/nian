import { colors, layout, start } from "./engine.js";
const $ = (s) => document.querySelector(s),
  key = "clever.adults.v1";
// 和 table.css 的骰色一致
const ink = {
  yellow: "#f7a90f",
  blue: "#1450b4",
  green: "#0f7a5c",
  orange: "#ef5a1c",
  purple: "#7a4596",
  pink: "#e8718d",
  silver: "#b9c4c6",
  gray: "#7d8794",
  turquoise: "#15878f",
  brown: "#9a5526",
  white: "#fbedcb",
};
// 骰子图里各色的位置
const order = Object.keys(ink);
const routes = ["初代", "二代", "三代", "四代", "红狐"];
const names = ["聪明绝顶", "加倍聪明", "聪明三次方", "永保聪明", "红狐混合盘"];
const notes = [
  "蓝白相加，紫色递增。用一笔串起五区奖励。",
  "蓝区改为双七，紫区逆行。橙区要小心负分。",
  "黄格先圈后叉，银骰带着小点一起入盘。",
  "先选绿区左右，蓝区改为从小到大。",
  "黄区看掷次，蓝区从 7 向两边延伸。",
  "蓝区步长会变，青区白格也能赚分。",
  "蓝白交叉定坐标，灰区从左边连片铺开。",
  "灰区绕开黑格，粉区的 1 有代价。",
  "黄区倒序，紫区借银盘加点。五种玩法同桌。",
];
let id = 0,
  n = 1,
  saved;
try {
  saved = JSON.parse(localStorage.getItem(key));
  if (saved && saved.phase !== "end") {
    id = saved.id;
    n = saved.n;
    $("#resume").hidden = false;
    $("#resume").textContent = "继续第 " + saved.round + " 轮";
  }
} catch {}
const dialog = $("dialog");
function ask(title, body, confirm = false) {
  dialog.querySelector("h2").textContent = title;
  dialog.querySelector("div").textContent = body;
  $("#yes").hidden = !confirm;
  dialog.returnValue = "";
  dialog.showModal();
}
function depart() {
  const match = start(id, n);
  try {
    localStorage.setItem(key, JSON.stringify(match));
  } catch {
    return ask("无法保存", "请允许本站使用本机存储后再开局。");
  }
  $("#ticket").classList.add("leaving");
  $("#go").disabled = true;
  setTimeout(
    () => location.assign("table.html"),
    matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 320,
  );
}
dialog.onclose = () => {
  if (dialog.returnValue === "yes") depart();
};
$("#go").onclick = () => {
  if (saved && saved.phase !== "end")
    ask(
      "重新开局？",
      "这会覆盖本机第 " + saved.round + " 轮的进度。返回后可以继续上局。",
      true,
    );
  else depart();
};
$("#rules").onclick = () =>
  ask(
    "怎么玩",
    "每掷选一颗骰，点亮格，再确认落笔。点数更小的骰子进入银盘，其余重掷。每回合最多选三次。白骰可以当任意颜色。\n\n被动玩家从银盘选骰，单人模式也有被动回合。五区分数相加，每只狐狸再加一次最低区分。\n\n" +
      notes[id] +
      " 开局后点「玩法」查看本盘细则。",
  );
function group(el, labels, current, change) {
  const root = $(el);
  root.replaceChildren(
    ...labels.map((label, i) => {
      const button = document.createElement("button");
      button.innerHTML = label;
      button.setAttribute("aria-pressed", i === current);
      button.onclick = () => {
        change(i);
        draw();
        root.children[i]?.focus({ preventScroll: true });
      };
      return button;
    }),
  );
}
function draw() {
  $("#createRoom").href = "table.html?create&id=" + id + "&n=" + Math.max(n, 2);
  try {
    const code = localStorage.cleverLastRoom;
    if (code && /^[A-Z2-9]{6}$/.test(code)) {
      $("#lastRoom").hidden = false;
      $("#lastRoom").href = "table.html?room=" + code;
    }
  } catch {}
  const g = id >> 1;
  group(
    "#route",
    routes.map((r, i) => "<b>" + (i + 1) + "</b>" + r),
    g,
    (i) => (id = i * 2),
  );
  group(
    "#mode",
    id === 8 ? ["混合"] : ["经典", "挑战"],
    id % 2,
    (i) => (id = g * 2 + i),
  );
  group("#people", ["单人", "2 人", "3 人", "4 人"], n - 1, (i) => (n = i + 1));
  $("#name").textContent = names[g];
  $("#intro").textContent = notes[id];
  $("#ticket").style.setProperty(
    "--ink",
    ["#1450b4", "#0f7a5c", "#7a4596", "#9a5526", "#c93413"][g],
  );
  $("#duration").textContent =
    [0, 6, 6, 5, 4][n] +
    " 轮，约 30 分钟" +
    (n > 1 ? "，传着一台设备玩" : "");
  const cs = colors(id);
  const mini = cs
    .map((k, i) => {
      const rows = layout(id, k);
      return (
        '<div style="--ink:' +
        ink[k] +
        ";--w:" +
        Math.max(...rows.map((r) => r.length)) +
        '">' +
        rows
          .flat()
          .map(
            (v) =>
              '<i class="' +
              (v === null ? "blank" : v === "X" ? "cross" : "") +
              '">' +
              (v === null ? "" : v === "X" ? "×" : String(v).replace(/^[黄蓝绿粉]/, "")) +
              "</i>",
          )
          .join("") +
        "</div>"
      );
    })
    .join("");
  $("#mini").innerHTML =
    '<div class="proof">' +
    mini +
    '</div><div class="set">' +
    [...cs, "white"]
      .map(
        (k, i) =>
          '<span style="--col:' +
          order.indexOf(k) +
          '"><i style="--v:' +
          ((i * 2 + 4) % 6) +
          ";--row:" +
          (["yellow", "pink", "silver", "white"].includes(k) ? 0 : 1) +
          '"></i></span>',
      )
      .join("") +
    "</div>";
}
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
draw();
