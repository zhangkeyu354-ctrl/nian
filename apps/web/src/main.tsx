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
import { PartyShell } from "./PartyShell.tsx";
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
function renderPartyGame(game: string): React.ReactNode {
  switch (game) {
    case "dbd": return <Online />;
    case "ma": return <MagicalAthlete />;
    case "cn": return <Codenames />;
    case "dm": return <DyingMessage />;
    case "rr": return <ReflexRace />;
    case "rk": return <Rummikub />;
    case "ss": return <SodaSmugglers />;
    case "xb": return <Xiabaiwang />;
    case "tp": case "fa": return <DrawingParty mode={game} />;
    case "nd": return <NaodongScale />;
    case "kb": return <Kariba />;
    case "bf": return <BossFighters />;
    case "ta": return <Menace />;
    case "du": return <Dnup />;
    case "sk": return <SkullKing />;
    case "cs": return <CrimeScene />;
    case "ba": return <BlackA />;
    case "jx": return <JinxO />;
    case "md": return <MiaoDian />;
    case "ww": return <WitsWagers />;
    case "tc": return <Tucano />;
    case "ps": return <Presages />;
    case "nn": return <NightNinja />;
    case "dd": return <DoodleDash />;
    case "dc": return <Decrypto />;
    case "tw": return <Twins />;
    case "sp": return <Spots />;
    default: return <p>该游戏尚未接入</p>;
  }
}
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
    <Suspense fallback={null}>
    {q.has("party") ? (
      <PartyShell renderGame={renderPartyGame} />
    ) : q.get("view") === "mobile-preview" ? (
      <Suspense fallback={null}>
        <MobilePreview />
      </Suspense>
    ) : q.get("view") === "fx" ? (
      <FxPreview />
    ) : q.get("view") === "props" ? (
      <Gallery />
    ) : q.get("game") === "tp" || q.get("game") === "fa" ? (
      <Suspense fallback={null}><DrawingParty mode={q.get("game") as "tp"|"fa"} /></Suspense>
    ) : q.get("game") === "wt" ? (
      <Suspense fallback={null}>{q.has("mock") ? <WitchTownMock /> : <WitchTown />}</Suspense>
    ) : q.get("game") === "xb" ? (
      <Suspense fallback={null}><Xiabaiwang /></Suspense>
    ) : q.get("game") === "ta" ? (
      <Suspense fallback={null}><Menace /></Suspense>
    ) : q.get("game") === "crime-scene" ? (
      <Suspense fallback={null}><CrimeScene /></Suspense>
    ) : q.get("game") === "bf" ? (
      <Suspense fallback={null}><BossFighters /></Suspense>
    ) : q.get("game") === "ba" ? (
      <Suspense fallback={null}><BlackA /></Suspense>
    ) : q.get("game") === "kb" ? (
      <Suspense fallback={null}><Kariba /></Suspense>
    ) : q.get("game") === "ww" ? (
      <Suspense fallback={null}><WitsWagers /></Suspense>
    ) : q.get("game") === "md" ? (
      <Suspense fallback={null}><MiaoDian /></Suspense>
    ) : q.get("game") === "dc" ? (
      <Suspense fallback={null}><Decrypto /></Suspense>
    ) : q.get("game") === "sp" ? (
      <Suspense fallback={null}><Spots /></Suspense>
    ) : q.get("game") === "tw" ? (
      <Suspense fallback={null}><Twins /></Suspense>
    ) : q.get("game") === "jx" ? (
      <Suspense fallback={null}><JinxO /></Suspense>
    ) : q.get("game") === "nd" ? (
      <Suspense fallback={null}><NaodongScale /></Suspense>
    ) : q.get("game") === "nn" ? (
      <Suspense fallback={null}><NightNinja /></Suspense>
    ) : q.get("game") === "sk" ? (
      <Suspense fallback={null}><SkullKing /></Suspense>
    ) : q.get("game") === "ps" ? (
      <Suspense fallback={null}><Presages /></Suspense>
    ) : q.get("game") === "dd" ? (
      <Suspense fallback={null}><DoodleDash /></Suspense>
    ) : q.get("game") === "tc" ? (
      <Suspense fallback={null}><Tucano /></Suspense>
    ) : q.get("game") === "du" ? (
      <Suspense fallback={null}><Dnup /></Suspense>
    ) : q.get("game") === "ss" ? (
      <Suspense fallback={null}><SodaSmugglers /></Suspense>
    ) : q.get("game") === "rk" ? (
      <Suspense fallback={null}><Rummikub /></Suspense>
    ) : q.get("game") === "dm" ? (
      <Suspense fallback={null}>
        <DyingMessage />
      </Suspense>
    ) : q.get("game") === "ma" ? (
      <Suspense fallback={null}>
        <MagicalAthlete />
      </Suspense>
    ) : q.get("game") === "rr" ? (
      <Suspense fallback={null}>
        <ReflexRace />
      </Suspense>
    ) : q.get("game") === "cn" ? (
      <Suspense fallback={null}>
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
