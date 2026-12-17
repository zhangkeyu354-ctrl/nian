// Preview-only renderer. The server decides every permission; the page sees
// neither the catalogue nor the shuffled mapping behind the available slots.
function renderWorkshop(root, view, names, send, doIt) {
  const status = view.supplement;
  if (!root || !status || status.completed === undefined) return;
  const seat = (i) => view.seats[i].name + (i === view.me ? "（你）" : "");
  const living = view.seats.flatMap((_, i) =>
    view.info.removed.includes(i) ? [] : [i],
  );
  function add(parent, tag, content, id) {
    const el = document.createElement(tag);
    if (id) el.id = id;
    if (content !== undefined) el.textContent = content;
    parent.append(el);
    return el;
  }
  function button(parent, id, text, fn) {
    const b = add(parent, "button", text, id);
    b.type = "button";
    b.onclick = doIt(async () => {
      if (!b.isConnected || b.disabled) return;
      b.disabled = true;
      try {
        await fn();
      } finally {
        if (b.isConnected) b.disabled = false;
      }
    });
    return b;
  }
  function select(parent, id, label, values, format = String) {
    const wrap = add(parent, "label", label + " ");
    const el = add(wrap, "select", undefined, id);
    for (const value of values)
      el.add(new Option(format(value), String(value)));
    return el;
  }
  function line(parent) {
    const row = add(parent, "div");
    row.className = "row";
    return row;
  }
  const capabilities = {
    lens: "可私看牌底",
    harbor: "可从牌底抽取",
    stamp: "每手结束前用或弃一张",
  };
  const kinds = {
    badge: "放置徽记",
    orbit: "全桌轮转",
    move: "转交徽记",
    share: "自由分配",
  };
  const describe = (item) =>
    item.id +
    (item.power
      ? " · " +
        (typeof item.power === "object"
          ? "手中最多 " + item.power.cap + " 张"
          : capabilities[item.power])
      : "");
  add(
    root,
    "strong",
    "工作坊 · 已探索 " + status.completed + " 处",
    "workProgress",
  );
  const marks = line(root);
  for (const item of status.badges)
    add(marks, "span", seat(item.seat) + "：" + describe(item)).className =
      "badge";
  if (status.bottom) {
    const bottom = line(root);
    const peek = button(bottom, "workPeek", "私看牌底", () => {
      detail.hidden = !detail.hidden;
      detail.textContent = detail.hidden
        ? ""
        : "仅你可见：" + names[status.bottom];
      peek.textContent = detail.hidden ? "私看牌底" : "收起牌底";
    });
    const detail = add(bottom, "span", "", "workBottom");
    detail.hidden = true;
  }
  if (status.waiting === null) {
    const row = line(root);
    if (status.ticket >= 0)
      button(
        row,
        "workRedeem",
        "交一张" + names[status.cost] + "，选一处展台",
        () => send({ redeem: status.ticket }),
      );
    if (status.reprints) {
      const box = line(root);
      const { choices, index } = status.reprints;
      const badge = select(
        box,
        "workOldItem",
        "旧作复展",
        choices.map((_, i) => i),
        (i) => describe(choices[i]),
      );
      const target = select(box, "workOldSeat", "交给", living, seat);
      target.value = String(view.me);
      button(box, "workRevisit", "交一张" + names[status.cost] + "复展", () =>
        send({
          revisit: {
            index,
            id: choices[Number(badge.value)].id,
            to: Number(target.value),
          },
        }),
      );
    }
    if (status.needsStamp) {
      const box = line(root);
      add(
        box,
        "small",
        "本手需先用牌，或从这里弃一张后再抽。",
        "workObligation",
      );
      const cards = view.privateZone.cards;
      const pick = select(
        box,
        "workStampCard",
        "弃哪张",
        cards.map((_, i) => i),
        (i) => i + 1 + " · " + names[cards[i]],
      );
      button(box, "workStamp", "弃置所选牌", () =>
        send({ stamp: Number(pick.value) }),
      );
    }
    if (status.canDrawTail)
      button(row, "workDrawTail", "从牌底抽一张", () => send({ tail: true }));
    return;
  }
  if (!status.own) {
    add(
      root,
      "p",
      "等待 " +
        seat(status.waiting) +
        (!view.seats[status.waiting].online
          ? " 重新入座"
          : status.trimming
            ? " 整理超出的手牌"
            : " 完成选择"),
      "workWaiting",
    );
    return;
  }
  if (status.trimming) {
    const { count, cap } = status.trimming;
    add(
      root,
      "p",
      "手中最多 " + cap + " 张，请选 " + count + " 张弃置。",
      "workTrimPrompt",
    );
    const box = line(root);
    const picks = view.privateZone.cards.map((card, i) => {
      const label = add(box, "label");
      label.className = "workTrimPick";
      const input = add(label, "input", undefined, "workTrim" + i);
      input.type = "checkbox";
      label.append(
        document.createTextNode(" " + (i + 1) + " · " + names[card]),
      );
      return input;
    });
    const chosen = () => picks.flatMap((p, i) => (p.checked ? [i] : []));
    const commit = button(root, "workTrimDone", "", () =>
      send({ trim: chosen() }),
    );
    const update = () => {
      const n = chosen().length;
      commit.disabled = n !== count;
      commit.textContent = "确认弃置（" + n + "/" + count + "）";
      picks.forEach((p) => (p.disabled = n === count && !p.checked));
    };
    picks.forEach((p) => (p.onchange = update));
    update();
    return;
  }
  const selection = status.own;
  if (selection.available) {
    const row = line(root);
    const slots = Array.from({ length: selection.available }, (_, i) => i);
    const slot = select(
      row,
      "workSlot",
      "未探索的展台",
      slots,
      (i) => "第 " + (i + 1) + " 处",
    );
    button(row, "workInspect", "仅我查看", () =>
      send({ slot: Number(slot.value) }),
    );
    add(root, "small", "打开后不能换选其他展台。");
    return;
  }
  add(root, "p", "仅你可见。确认一项立即使用，其余本场不生效。", "workPrivate");
  const choices = selection.choices;
  const choice = select(
    root,
    "workChoice",
    "选择展签",
    choices.map((_, i) => i),
    (i) => describe(choices[i]) + " · " + kinds[choices[i].effect],
  );
  const fields = add(root, "div");
  function update() {
    fields.replaceChildren();
    const index = Number(choice.value);
    const item = choices[index];
    const ids = selection.badgeIds;
    let params = () => ({});
    if (item.effect === "badge") {
      const place = select(fields, "workTarget", "给谁", living, seat);
      place.value = String(view.me);
      params = () => ({ to: Number(place.value) });
    } else if (item.effect === "orbit") {
      const direction = select(
        fields,
        "workDirection",
        "按照座位",
        [1, -1],
        (i) => (i === 1 ? "向后" : "向前"),
      );
      params = () => ({ direction: Number(direction.value) });
    } else if (item.effect === "move" && ids.length && living.length > 1) {
      const badge = select(fields, "workBadge", "转交哪枚", ids);
      const target = add(fields, "div");
      let to;
      function destinations() {
        target.replaceChildren();
        const from = status.badges.find((b) => b.id === badge.value).seat;
        to = select(
          target,
          "workTarget",
          "给谁",
          living.filter((i) => i !== from),
          seat,
        );
      }
      badge.onchange = destinations;
      destinations();
      params = () => ({ badge: badge.value, to: Number(to.value) });
    } else if (item.effect === "share") {
      const assignments = add(fields, "div", undefined, "workAllocation");
      const order = [...ids];
      const seats = ids.map((_, i) => living[i % living.length]);
      function build() {
        assignments.replaceChildren();
        ids.forEach((_, i) => {
          const row = line(assignments);
          const remaining = ids.filter((k) => !order.slice(0, i).includes(k));
          const allowed = living.filter(
            (k) => !seats.slice(i - (i % living.length), i).includes(k),
          );
          if (!remaining.includes(order[i])) order[i] = remaining[0];
          if (!allowed.includes(seats[i])) seats[i] = allowed[0];
          const badge = select(
            row,
            "workBadge" + i,
            "第 " + (i + 1) + " 枚",
            remaining,
          );
          badge.value = order[i];
          const target = select(row, "workSeat" + i, "给谁", allowed, seat);
          target.value = String(seats[i]);
          badge.onchange = () => {
            order[i] = badge.value;
            build();
          };
          target.onchange = () => {
            seats[i] = Number(target.value);
            build();
          };
        });
      }
      build();
      params = () => ({ badges: order, seats });
    }
    if ((item.effect === "share" || item.effect === "move") && !ids.length)
      add(fields, "small", "桌面没有可分配的徽记，确认后不会移动任何徽记。");
    const row = line(fields);
    button(row, "workConfirm", "确认使用", () =>
      send({ choice: index, ...params() }),
    ).className = "primary";
  }
  choice.onchange = update;
  update();
}
