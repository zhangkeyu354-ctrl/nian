/** 秒懂各处共用的小件：规则、弹层、头像、座位颜色 */
import { nameInitial } from "../nickname.ts";
import React from "react";
import { StopMark } from "./art.tsx";

export const SEAT_COLORS = ["#f0a020", "#e0566b", "#3d7fd6", "#2ea283", "#8d5cc8", "#d9732e", "#4aa8c2"];
export const initial = (n: string) => nameInitial(n.replace(/^人机/, ""));

export function Avatar({ seat, name, size = 30 }: { seat: number; name: string; size?: number }) {
  return (
    <span className="dd-ava" style={{ background: SEAT_COLORS[seat], width: size, height: size, fontSize: size * 0.46 }}>
      {initial(name)}
    </span>
  );
}

/* ---------------- 规则 ---------------- */
export const RULES = (
  <div className="dd-rules">
    <h3>一句话</h3>
    <p>每轮一人猜，其余人同时画同一个词。最先画完的人最先被看，画得又快又准才能得分。</p>
    <h3>一轮怎么玩</h3>
    <ol>
      <li>
        <b>选号</b>：猜词者看不到词卡，只能从 1–7 里选一个号码。画手们看到这个号码上的词。
      </li>
      <li>
        <b>开画</b>：所有画手同时开始画。
        <br />
        第一个点「画好了」的人拿到 <b>金色圆柱</b>。
        <br />
        第二个画完的人拿到 <b>停止骰</b>，马上连续掷骰；骰子只有一面是 <span className="dd-inline-stop"><StopMark size={16} /></span> 停止，其余五面空白。
        <br />
        掷出停止，所有人立刻停笔，没画完的也一样。
      </li>
      <li>
        <b>翻画猜词</b>：先翻圆柱那幅，猜词者猜一次；猜错再翻骰子那幅，再猜一次；还不对，剩下的画一起翻开，最后猜一次。
      </li>
      <li>
        <b>得分</b>：在哪一组猜中，那一组的每位画手和猜词者各得 1 分；之前没被猜中的画手不得分。三次都错，这轮谁都不得分。
      </li>
    </ol>
    <h3>3 人局</h3>
    <p>不用金色圆柱。第一个画完的人直接拿骰子掷，翻画也是先看他的，再看另一位的，一共猜两次。</p>
    <h3>轮数</h3>
    <p>3–4 人玩 12 轮；5、6、7 人分别玩 10、12、14 轮。每人当猜词者的次数一样多。最后总分最高者获胜，同分共享胜利。</p>
    <h3>画画规定</h3>
    <ul>
      <li>不能写字母、数字或文字。画里有字，大家确认后换一张新词卡重来这一轮（猜词者和分数不变）。</li>
      <li>可以画符号：箭头、货币符号、音符、数学符号都行。</li>
      <li>不能出声提示。</li>
    </ul>
    <h3>怎样算猜对</h3>
    <ul>
      <li>答出卡上的词就算对；卡上用「/」分开的几种说法都算。</li>
      <li>意思一样的说法、相关的动作（例如「潜水员」答「潜水」）也算，由画手们投票决定，过半同意就算对。</li>
    </ul>
    <h3>线上版说明</h3>
    <ul>
      <li>原版第一位猜词者是年纪最大的人，这里随机决定，之后按座位轮流。</li>
      <li>两人同时画完时，服务器先收到谁的就算谁先。</li>
      <li>家庭模式：每张卡上带星号的难词不能选。</li>
      <li>翻画时，每幅画会照作画的顺序一笔一笔重现一遍。</li>
      <li>人机画的画取自真人随手画的「Quick, Draw!」数据集（Google，CC BY 4.0）；它不会画的词就只画几个圈。</li>
      <li>电脑上可以用键盘：1–3 换粗细，E 换橡皮，Ctrl+Z 撤销，空格掷骰。</li>
      <li>防卡住：持骰的人 8 秒不掷，系统替他接着掷；一轮画了 150 秒还没停，系统自动叫停。</li>
    </ul>
  </div>
);
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="dd-sheet-wrap" onClick={onClose}>
      <div className="dd-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button className="dd-x" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="dd-sheet-body">{children}</div>
      </div>
    </div>
  );
}

