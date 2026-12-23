// 从 Open Agricola 的中文包和卡牌清单里挑出本站用到的牌，生成一个文件。
// 用法：node scripts/ag-engine/text.mjs <open-agricola 目录>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const from = process.argv[2], dir = join(from, "public/i18n"), pick = p => readdirSync(dir).find(f => p.test(f));
const read = f => JSON.parse(readFileSync(f, "utf8")), core = read(join(dir, pick(/^zh\./))).messages, faces = read(join(dir, pick(/^zh-cards\./))).messages, manifest = read(join(from, "public/cards-manifest.json"));
const want = id => /^([A-EM]\d{3}_|C(?:WM|FL|E|G|I|NL|PI|WA|Z)\d{3}_|Major_)/.test(id), messages = {}, cards = {};
for (const [k, v] of Object.entries(core)) if (!/^(platform|beta|feedback|llm|webPush|prerelease|test|team)\./.test(k) && !/^ui\.(outcomeRehearsal|copy\.(?!components_(board|interaction)))/.test(k)) messages[k] = v;
for (const [k, v] of Object.entries(faces)) { const [group, id] = k.split("."); if (v && (group === "parentFaces" || (group === "cardFaces" || group === "cards") && want(id))) messages[k] = v; }
const KEEP = ["id", "name", "deck", "number", "type", "playerActionCardType", "category", "cost", "altCosts", "players", "vp", "extraVp", "passing", "returnCards", "removesPaidCard", "isCookery", "isBaking", "alsoCountsAs", "exchanges"];
for (const [id, { meta }] of Object.entries(manifest)) if (want(id)) cards[id] = Object.fromEntries(KEEP.flatMap(k => meta[k] === undefined || Array.isArray(meta[k]) && !meta[k].length ? [] : [[k, meta[k]]]));
// 上游把泥煤船的两个图标认错了：2 燃料换的是谷物，3 燃料换的是蔬菜
for (const e of cards.M081_PeatBoat.exchanges) { if (e.to.sheep) e.to = { grain: 1 }; if (e.to.food) e.to = { vegetable: 1 }; }
messages["cardFaces.M081_PeatBoat.description"] = messages["cardFaces.M081_PeatBoat.description"].replace("1 <SHEEP>", "1 <GRAIN>").replace("1 <FOOD>", "1 <VEGETABLE>");
writeFileSync(new URL("../../packages/agricola/data/text.zh.json", import.meta.url), JSON.stringify({ messages, cards }));
const missing = Object.keys(cards).filter(id => !messages[`cardFaces.${id}.name`]); console.log(Object.keys(cards).length + " 张牌，" + Object.keys(messages).length + " 条文字，缺中文名：" + (missing.join(" ") || "没有"));
