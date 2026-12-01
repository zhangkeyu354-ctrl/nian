import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { UpdateBanner } from "./UpdateBanner.tsx";
const App = lazy(() => import("./App.tsx").then(m => ({ default: m.App })));
import "./style.css";
import "./visuals.css";
import { SettingsProvider } from "./Settings.tsx";
import { CrashGuard } from "./CrashGuard.tsx";
const Gallery = lazy(() => import("./Gallery.tsx").then(m => ({ default: m.Gallery })));
const MobilePreview = lazy(() =>
  import("./MobilePreview.tsx").then((m) => ({ default: m.MobilePreview })),
);
const Online = lazy(() => import("./Online.tsx").then(m => ({ default: m.Online })));
const DyingMessage = lazy(() =>
  import("./dm/DyingMessage.tsx").then((m) => ({ default: m.DyingMessage })),
);
const DrawingParty = lazy(() => import("./drawing/DrawingParty.tsx").then(m => ({default:m.DrawingParty})));
const WitchTown = lazy(() => import("./wt/WitchTown.tsx").then(m => ({ default: m.WitchTown })));
const WitchTownMock = lazy(() => import("./wt/Mock.tsx").then(m => ({ default: m.WitchTownMock })));
const Rummikub = lazy(() => import('./rk/Rummikub.tsx').then(m => ({ default: m.Rummikub })));
const NightNinja = lazy(() => import("./nn/NightNinja.tsx").then(m => ({default:m.NightNinja})));
const SkullKing = lazy(() => import("./sk/SkullKing.tsx").then(m => ({default:m.SkullKing})));
const DoodleDash = lazy(() => import("./dd/DoodleDash.tsx").then(m => ({default:m.DoodleDash})));
const Tucano = lazy(() => import("./tc/Tucano.tsx").then(m => ({default:m.Tucano})));
const Presages = lazy(() => import("./ps/Presages.tsx").then(m => ({default:m.Presages})));
const Dnup = lazy(() => import("./du/Dnup.tsx").then(m => ({default:m.Dnup})));
const SodaSmugglers = lazy(() => import("./ss/SodaSmugglers.tsx").then(m => ({default:m.SodaSmugglers})));
const Menace = lazy(() => import("./ta/Menace.tsx").then(m => ({default:m.Menace})));
const CrimeScene = lazy(() => import("./cs/CrimeScene.tsx"));
const BossFighters = lazy(() => import("./bf/BossFighters.tsx").then(m => ({default:m.BossFighters})));
const Kariba = lazy(() => import("./kb/Kariba.tsx").then(m => ({default:m.Kariba})));
const BlackA = lazy(() => import("./ba/BlackA.tsx").then(m => ({default:m.BlackA})));
const WitsWagers = lazy(() => import("./ww/WitsWagers.tsx").then(m => ({default:m.WitsWagers})));
const MiaoDian = lazy(() => import("./md/MiaoDian.tsx").then(m => ({default:m.MiaoDian})));
const Spots = lazy(() => import("./sp/Spots.tsx").then(m => ({default:m.Spots})));
const Twins = lazy(() => import("./tw/Twins.tsx").then(m => ({default:m.Twins})));
const Decrypto = lazy(() => import("./dc/Decrypto.tsx").then(m => ({default:m.Decrypto})));
const JinxO = lazy(() => import("./jx/JinxO.tsx").then(m => ({default:m.JinxO})));
const NaodongScale = lazy(() => import("./nd/NaodongScale.tsx").then(m => ({default:m.NaodongScale})));
const q = new URLSearchParams(location.search);
const Xiabaiwang = lazy(() => import('./xb/Xiabaiwang.tsx').then(m => ({default:m.Xiabaiwang})));
const GameLobby = lazy(() => import("./GameLobby.tsx").then(m => ({ default: m.GameLobby })));
import { GameHall } from "./GameHall.tsx";
const FeedbackAdmin = lazy(() => import("./SiteFeedback.tsx").then(m => ({ default: m.FeedbackAdmin })));
const SiteStatus = lazy(() => import("./SiteStatus.tsx").then(m => ({ default: m.SiteStatus })));
const FxPreview = lazy(() => import("./BoardFx.tsx").then(m => ({ default: m.FxPreview })));
const Codenames = lazy(() =>
  import("./cn/Codenames.tsx").then((m) => ({ default: m.Codenames })),
);
const ReflexRace = lazy(() =>
  import("./rr/ReflexRace.tsx").then((m) => ({ default: m.ReflexRace })),
);
const MagicalAthlete = lazy(() =>
  import("./ma/MagicalAthlete.tsx").then((m) => ({
    default: m.MagicalAthlete,
  })),
);
/**
 * 路由：
 *   /                  桌游合集首页（选游戏）
 *   /?game=ma[&room=]  魔法运动员
 *   /?game=cn[&room=]  行动代号
 *   /?game=rr[&room=]  眼疾手快
 *   /?online=1、/?room=XXXX   黎明杀机联机（原有入口不变）
 *   /?hotseat=1        黎明杀机本机热座
 *   /?view=...         样稿与图鉴
 */
createRoot(document.getElementById("root")!).render(
  <CrashGuard>
  <UpdateBanner />
  <SettingsProvider>
    <Suspense fallback={<p style={{padding:24,color:"#999"}}>正在打开…</p>}>
    {q.get("view") === "mobile-preview" ? (
      <Suspense fallback={<p>正在打开手机样稿…</p>}>
        <MobilePreview />
      </Suspense>
    ) : q.get("view") === "fx" ? (
      <FxPreview />
    ) : q.get("view") === "props" ? (
      <Gallery />
    ) : q.get("game") === "tp" || q.get("game") === "fa" ? (
      <Suspense fallback={<p>正在打开绘画派对…</p>}><DrawingParty mode={q.get("game") as "tp"|"fa"} /></Suspense>
    ) : q.get("game") === "wt" ? (
      <Suspense fallback={<p>正在打开女巫镇…</p>}>{q.has("mock") ? <WitchTownMock /> : <WitchTown />}</Suspense>
    ) : q.get("game") === "xb" ? (
      <Suspense fallback={<p>正在打开瞎掰王…</p>}><Xiabaiwang /></Suspense>
    ) : q.get("game") === "ta" ? (
      <Suspense fallback={<p>正在登舰…</p>}><Menace /></Suspense>
    ) : q.get("game") === "crime-scene" ? (
      <Suspense fallback={<p>正在打开犯罪现场…</p>}><CrimeScene /></Suspense>
    ) : q.get("game") === "bf" ? (
      <Suspense fallback={<p>正在打开魔王试炼…</p>}><BossFighters /></Suspense>
    ) : q.get("game") === "ba" ? (
      <Suspense fallback={<p>正在打开双黑A五十K…</p>}><BlackA /></Suspense>
    ) : q.get("game") === "kb" ? (
      <Suspense fallback={<p>正在打开卡里巴湖…</p>}><Kariba /></Suspense>
    ) : q.get("game") === "ww" ? (
      <Suspense fallback={<p>正在打开一智千金…</p>}><WitsWagers /></Suspense>
    ) : q.get("game") === "md" ? (
      <Suspense fallback={<p>正在打开喵电感应…</p>}><MiaoDian /></Suspense>
    ) : q.get("game") === "dc" ? (
      <Suspense fallback={<p>正在打开截码战…</p>}><Decrypto /></Suspense>
    ) : q.get("game") === "sp" ? (
      <Suspense fallback={<p>正在打开狗运当骰…</p>}><Spots /></Suspense>
    ) : q.get("game") === "tw" ? (
      <Suspense fallback={<p>正在打开双胞胎…</p>}><Twins /></Suspense>
    ) : q.get("game") === "jx" ? (
      <Suspense fallback={<p>正在打开 JinxO…</p>}><JinxO /></Suspense>
    ) : q.get("game") === "nd" ? (
      <Suspense fallback={<p>正在打开脑洞量表…</p>}><NaodongScale /></Suspense>
    ) : q.get("game") === "nn" ? (
      <Suspense fallback={<p>正在打开忍者之夜…</p>}><NightNinja /></Suspense>
    ) : q.get("game") === "sk" ? (
      <Suspense fallback={<p>正在打开骷髅王…</p>}><SkullKing /></Suspense>
    ) : q.get("game") === "ps" ? (
      <Suspense fallback={<p>正在打开奥秘小队…</p>}><Presages /></Suspense>
    ) : q.get("game") === "dd" ? (
      <Suspense fallback={<p>正在打开秒懂…</p>}><DoodleDash /></Suspense>
    ) : q.get("game") === "tc" ? (
      <Suspense fallback={<p>正在打开巨嘴鸟…</p>}><Tucano /></Suspense>
    ) : q.get("game") === "du" ? (
      <Suspense fallback={<p>正在打开反转王牌…</p>}><Dnup /></Suspense>
    ) : q.get("game") === "ss" ? (
      <Suspense fallback={<p>正在打开汽水走私犯…</p>}><SodaSmugglers /></Suspense>
    ) : q.get("game") === "rk" ? (
      <Suspense fallback={<p>正在打开拉密…</p>}><Rummikub /></Suspense>
    ) : q.get("game") === "dm" ? (
      <Suspense fallback={<p>正在打开请留遗言…</p>}>
        <DyingMessage />
      </Suspense>
    ) : q.get("game") === "ma" ? (
      <Suspense fallback={<p>正在打开魔法运动员…</p>}>
        <MagicalAthlete />
      </Suspense>
    ) : q.get("game") === "rr" ? (
      <Suspense fallback={<p>正在打开眼疾手快…</p>}>
        <ReflexRace />
      </Suspense>
    ) : q.get("game") === "cn" ? (
      <Suspense fallback={<p>正在打开行动代号…</p>}>
        <Codenames />
      </Suspense>
    ) : q.has("hotseat") ? (
      <App />
    ) : q.has("room") || q.has("online") ? (
      <Online />
    ) : q.get("view") === "status" ? (
      <SiteStatus />
    ) : q.get("view") === "feedback" ? (
      <FeedbackAdmin />
    ) : q.get("view") === "old-hall" ? (
      <GameLobby />
    ) : (
      <GameHall />
    )}
    </Suspense>
  </SettingsProvider>
  </CrashGuard>,
);
import "./board-visuals.css";
import "./mobile-game.css";
