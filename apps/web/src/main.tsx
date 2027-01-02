import { invalidRoomInvitation } from "./room-entry-intent.ts";
import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { ReceiptMount } from "./rt/ReceiptMount.tsx";
import { UpdateBanner } from "./UpdateBanner.tsx";
import { installAssetFallback } from "./asset-fallback.ts";
import { initializeAccount, accountPending, subscribeAccount } from "./account.ts";
import { installNicknameBridge } from "./nickname.ts";
import { installSeatBackup, stampNewPartyLinks } from "./party-credentials.ts";
installSeatBackup();
installNicknameBridge();
initializeAccount();
stampNewPartyLinks();
installAssetFallback();
const App = lazy(() => import("./App.tsx").then(m => ({ default: m.App })));
import "./style.css";
import "./visuals.css";
import "./feel/feel.css";
import { FeelToastHost, toast } from "./feel/toast.tsx";
window.addEventListener("account-save-failed",()=>toast("账号资料尚未同步，请确认网络连接，游戏不受影响","warn",3500));
import { SettingsProvider } from "./Settings.tsx";
import { CrashGuard } from "./CrashGuard.tsx";
import type { PkmPartyLobbyControls } from "./PartyShell.tsx";
const Gallery = lazy(() => import("./Gallery.tsx").then(m => ({ default: m.Gallery })));
const MobilePreview = lazy(() =>
  import("./MobilePreview.tsx").then((m) => ({ default: m.MobilePreview })),
);
const UnoArtPreview = lazy(() => import('./un/art-preview/ArtPreview.tsx').then(m => ({ default: m.ArtPreview })));
const Online = lazy(() => import("./Online.tsx").then(m => ({ default: m.Online })));
const DyingMessage = lazy(() =>
  import("./dm/DyingMessage.tsx").then((m) => ({ default: m.DyingMessage })),
);
const Tale = lazy(() => import("./tp/Tale.tsx").then(m => ({ default: m.Tale })));
const DrawingParty = lazy(() => import("./drawing/DrawingParty.tsx").then(m => ({default:m.DrawingParty})));
const WitchTown = lazy(() => import("./wt/WitchTown.tsx").then(m => ({ default: m.WitchTown })));
const WitchTownMock = lazy(() => import("./wt/Mock.tsx").then(m => ({ default: m.WitchTownMock })));
const Rummikub = lazy(() => import('./rk/Rummikub.tsx').then(m => ({ default: m.Rummikub })));
const NightNinja = lazy(() => import("./nn/NightNinja.tsx").then(m => ({default:m.NightNinja})));
const CriminalDance = lazy(() => import("./hd/CriminalDance.tsx").then(m => ({default:m.CriminalDance})));
const Flip7V = lazy(() => import("./fv/Flip7V.tsx").then(m => ({default:m.Flip7V})));
const Flip7 = lazy(() => import("./fl/Flip7.tsx").then(m => ({default:m.Flip7})));
const SkullKing = lazy(() => import("./sk/SkullKing.tsx").then(m => ({default:m.SkullKing})));
const DoodleDash = lazy(() => import("./dd/DoodleDash.tsx").then(m => ({default:m.DoodleDash})));
const LoveLetter=lazy(()=>import("./ll/LoveLetter.tsx").then(m=>({default:m.LoveLetter})));
const Cascadia = lazy(() => import("./ca/Cascadia.tsx").then(m => ({ default: m.Cascadia })));
const PokemonSplendor = lazy(() => import("./pkm/PokemonSplendor.tsx").then(m => ({ default: m.PokemonSplendor })));
const EkPreview = lazy(() => import("./ek/EkPreview.tsx").then(m => ({ default: m.EkPreview })));
const RichTown=lazy(()=>import("./rt/RichTown.tsx").then(m=>({default:m.RichTown})));
const ScoutCircus=lazy(()=>import("./scout/ScoutCircus.tsx").then(m=>({default:m.ScoutCircus})));
const DrawingImpostor = lazy(() => import("./di/DrawingImpostor.tsx").then(m => ({default:m.DrawingImpostor})));
const Tucano = lazy(() => import("./tc/Tucano.tsx").then(m => ({default:m.Tucano})));
const Harmonies = lazy(() => import("./hm/Harmonies.tsx").then(m => ({default:m.Harmonies})));
const Azul = lazy(() => import("./az/Azul.tsx").then(m => ({default:m.Azul})));
const Presages = lazy(() => import("./ps/Presages.tsx").then(m => ({default:m.Presages})));
const Dnup = lazy(() => import("./du/Dnup.tsx").then(m => ({default:m.Dnup})));
const SodaSmugglers = lazy(() => import("./ss/SodaSmugglers.tsx").then(m => ({default:m.SodaSmugglers})));
const Rose = lazy(() => import("./rose/Rose.tsx"));
const Menace = lazy(() => import("./ta/Menace.tsx").then(m => ({default:m.Menace})));
const CrimeScene = lazy(() => import("./cs/CrimeScene.tsx"));
const BossFighters = lazy(() => import("./bf/BossFighters.tsx").then(m => ({default:m.BossFighters})));
const Kariba = lazy(() => import("./kb/Kariba.tsx").then(m => ({default:m.Kariba})));
const SixNimmt = lazy(() => import("./nm/SixNimmt.tsx").then(m => ({default:m.SixNimmt})));
const LiarsTavern = lazy(() => import("./lt/LiarsTavern.tsx").then(m => ({default:m.LiarsTavern})));
const WordMahjong = lazy(() => import("./wm/WordMahjong.tsx").then(m => ({default:m.WordMahjong})));
const Cabo = lazy(() => import("./cb/Cabo.tsx").then(m => ({default:m.Cabo})));
const Splendor = lazy(() => import("./gm/Splendor.tsx").then(m => ({default:m.Splendor})));
const SplendorDuel = lazy(() => import("./sd/Duel.tsx").then(m => ({default:m.SplendorDuel})));
const Cz = lazy(() => import("./cz/Cz.tsx").then(m => ({ default: m.Cz })));
const LaCuenta = lazy(() => import("./lc/LaCuenta.tsx").then(m => ({default:m.LaCuenta})));
const Uno = lazy(() => import("./un/Uno.tsx").then(m => ({default:m.Uno})));
const BlackA = lazy(() => import("./ba/BlackA.tsx").then(m => ({default:m.BlackA})));
const WitsWagers = lazy(() => import("./ww/WitsWagers.tsx").then(m => ({default:m.WitsWagers})));
const MiaoDian = lazy(() => import("./md/MiaoDian.tsx").then(m => ({default:m.MiaoDian})));
const HuaWuYu = lazy(() => import("./hw/HuaWuYu.tsx").then(m => ({default:m.HuaWuYu})));
const Spots = lazy(() => import("./sp/Spots.tsx").then(m => ({default:m.Spots})));
const Twins = lazy(() => import("./tw/Twins.tsx").then(m => ({default:m.Twins})));
const ArthurGame = lazy(() => import("./arthur/ArthurGame.tsx"));
const Decrypto = lazy(() => import("./dc/Decrypto.tsx").then(m => ({default:m.Decrypto})));
const SoClover = lazy(() => import("./sc/SoClover.tsx").then(m => ({default:m.SoClover})));
const Abraca = lazy(() => import("./ab/Abraca.tsx").then(m => ({ default: m.Abraca })));
const AbracaWho = lazy(() => import("./aw/Who.tsx").then(m => ({ default: m.Who })));
const Agricola = lazy(() => import("./ag/Agricola.tsx").then(m => ({ default: m.Agricola })));
const Landmarks = lazy(() => import("./ld/Landmarks.tsx").then(m => ({ default: m.Landmarks })));
const Petiquette = lazy(() => import("./pq/Petiquette.tsx").then(m => ({ default: m.Petiquette })));
const Woodland = lazy(() => import("./wl/Woodland.tsx").then(m => ({ default: m.Woodland })));
const GoodCop = lazy(() => import("./gc/GoodCop.tsx").then(m => ({ default: m.GoodCop })));
const TakeTime = lazy(() => import("./tt/TakeTime.tsx").then(m => ({ default: m.TakeTime })));
const Clever = lazy(() => import("./clever/Clever.tsx").then(m => ({ default: m.Clever })));
const Collect = lazy(() => import("./dy/Collect.tsx").then(m => ({ default: m.Collect })));
const Cubirds = lazy(() => import("./fn/Cubirds.tsx").then(m => ({ default: m.Cubirds })));
const Mascarade = lazy(() => import("./mq/Mascarade.tsx").then(m => ({ default: m.Mascarade })));
const FirstContact = lazy(() => import("./fc/FirstContact.tsx").then(m => ({ default: m.FirstContact })));
const Millions = lazy(() => import("./bw/Millions.tsx").then(m => ({ default: m.Millions })));
const WanderingTowers = lazy(() => import("./wft/WanderingTowers.tsx").then(m => ({ default: m.WanderingTowers })));
const ModernArt = lazy(() => import("./moa/ModernArt.tsx").then(m => ({ default: m.ModernArt })));
const Mz = lazy(() => import("./mz/Mz.tsx").then(m => ({ default: m.Mz })));
const HalliGalli = lazy(() => import("./hg/HalliGalli.tsx").then(m => ({ default: m.HalliGalli })));
const SkyTeam = lazy(() => import("./sky/SkyTeam.tsx").then(m => ({ default: m.SkyTeam })));
const EternalDecks = lazy(() => import("./ed/EternalDecks.tsx").then(m => ({ default: m.EternalDecks })));
const Mindbug = lazy(() => import("./mb/Mindbug.tsx").then(m => ({ default: m.Mindbug })));
const Catan = lazy(() => import("./ct/Catan.tsx").then(m => ({ default: m.Catan })));
const Guandan = lazy(() => import("./gd/Guandan.tsx").then(m => ({ default: m.Guandan })));
const TheGang = lazy(() => import("./tg/TheGang.tsx").then(m => ({ default: m.TheGang })));
const Muffin = lazy(() => import("./mt/Muffin.tsx").then(m => ({ default: m.Muffin })));
const BombBusters = lazy(() => import("./bb/BombBusters.tsx").then(m => ({ default: m.BombBusters })));
const LasVegas = lazy(() => import("./lv/LasVegas.tsx").then(m => ({ default: m.LasVegas })));
const Miams = lazy(() => import("./mi/Miams.tsx").then(m => ({ default: m.Miams })));
const GrandHotel = lazy(() => import("./gh/GrandHotel.tsx").then(m => ({ default: m.GrandHotel })));
const CoffeeRush = lazy(() => import("./cr/CoffeeRush.tsx").then(m=>({default:m.CoffeeRush})));
const Undercover = lazy(() => import("./undercover/Undercover.tsx").then(m => ({default:m.Undercover})));
const Werewords = lazy(() => import("./we/Werewords.tsx").then(m => ({default:m.Werewords})));
const JinxO = lazy(() => import("./jx/JinxO.tsx").then(m => ({default:m.JinxO})));
const NaodongScale = lazy(() => import("./nd/NaodongScale.tsx").then(m => ({default:m.NaodongScale})));
const ImTheBoss = lazy(() => import("./itb/ImTheBoss.tsx").then(m => ({default:m.ImTheBoss})));
import { watchVisits } from "./visit.ts";
import { resumeIfDropped, watchRoom } from "./resume-guard.ts";
const q = new URLSearchParams(location.search);
watchVisits();
const Xiabaiwang = lazy(() => import('./xb/Xiabaiwang.tsx').then(m => ({default:m.Xiabaiwang})));
const GameLobby = lazy(() => import("./GameLobby.tsx").then(m => ({ default: m.GameLobby })));
import { HallNav } from "./HallNav.tsx";
import { installSiteSound } from "./feel/site-sound.ts";
// 大厅/普通房不需要派对房的语音与各游戏设置；直接进入派对房时才加载。
const PartyShell = lazy(() => import("./PartyShell.tsx").then(m => ({ default: m.PartyShell })));
const FeedbackAdmin = lazy(() => import("./SiteFeedback.tsx").then(m => ({ default: m.FeedbackAdmin })));
const SiteStatus = lazy(() => import("./SiteStatus.tsx").then(m => ({ default: m.SiteStatus })));
const FxPreview = lazy(() => import("./BoardFx.tsx").then(m => ({ default: m.FxPreview })));
const FeelDemo = lazy(() => import("./feel/FeelDemo.tsx").then(m => ({ default: m.FeelDemo })));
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
function renderPartyGame(game: string, credentials: { code: string; token: string }, partyHost: boolean, pkmLobby?: PkmPartyLobbyControls): React.ReactNode {
  switch (game) {
    case "dbd": return <Online {...credentials} />;
    case "ma": return <MagicalAthlete {...credentials} partyHost={partyHost} />;
    case "cn": return <Codenames {...credentials} />;
    case "dm": return <DyingMessage {...credentials} />;
    case "rr": return <ReflexRace {...credentials} />;
    case "rk": return <Rummikub {...credentials} />;
    case "ss": return <SodaSmugglers {...credentials} />;
    case "xb": return <Xiabaiwang {...credentials} />;
    case "tp": return <Tale {...credentials} />;
    case "fa": return <DrawingParty mode="fa" {...credentials} />;
    case "nd": return <NaodongScale {...credentials} />;
    case "kb": return <Kariba {...credentials} />;
    case "nm": return <SixNimmt {...credentials} />;
    case "lt": return <LiarsTavern {...credentials} />;
    case "wm": return <WordMahjong {...credentials} />;
    case "cb": return <Cabo {...credentials} />;
    case "gm": return <Splendor {...credentials} />;
    case "sd": return <SplendorDuel {...credentials} />;
    case "cz": return <Cz {...credentials} />;
    case "lc": return <LaCuenta {...credentials} />;
    case "un": return <Uno {...credentials} />;
    case "bf": return <BossFighters {...credentials} />;
    case "rose": return <Rose {...credentials} />;
    case "ta": return <Menace {...credentials} />;
    case "du": return <Dnup {...credentials} />;
    case "sk": return <SkullKing {...credentials} />;
    case "cs": return <CrimeScene {...credentials} />;
    case "ba": return <BlackA {...credentials} />;
    case "cr": return <CoffeeRush {...credentials} />;
    case "ab": return <Abraca {...credentials} />;
    case "aw": return <AbracaWho {...credentials} />;
    case "ag": return <Agricola {...credentials} />;
    case "ld": return <Landmarks {...credentials} />;
    case "pq": return <Petiquette {...credentials} />;
    case "wl": return <Woodland {...credentials} />;
    case "gc": return <GoodCop {...credentials} />;
    case "tt": return <TakeTime {...credentials} />;
    case "bb": return <BombBusters {...credentials} />;
    case "clever": return <Clever {...credentials} />;
    case "dy": return <Collect {...credentials} />;
    case "fn": return <Cubirds {...credentials} />;
    case "mq": return <Mascarade {...credentials} />;
    case "fc": return <FirstContact {...credentials} />;
    case "bw": return <Millions {...credentials} />;
    case "wft": return <WanderingTowers {...credentials} />;
    case "moa": return <ModernArt {...credentials} />;
    case "mz": return <Mz {...credentials} />;
    case "hg": return <HalliGalli {...credentials} />;
    case "ds": return <iframe title="深海任务" key={credentials.code} src="/deep-sea.html?party=1" style={{width:"100%",height:"100%",display:"block",border:0}} onLoad={e=>e.currentTarget.contentWindow?.postMessage({ds:credentials},location.origin)} />;
    case "sky": return <SkyTeam {...credentials} />;
    case "ed": return <EternalDecks {...credentials} />;
    case "gd": return <Guandan {...credentials} />;
    case "mb": return <Mindbug {...credentials} />;
    case "ct": return <Catan {...credentials} />;
    case "tg": return <TheGang {...credentials} />;
    case "mt": return <Muffin {...credentials} />;
    case "lv": return <LasVegas {...credentials} />;
    case "mi": return <Miams {...credentials} />;
    case "gh": return <GrandHotel {...credentials} />;
    case "uc": return <Undercover {...credentials} />;
    case "we": return <Werewords {...credentials} />;
    case "jx": return <JinxO {...credentials} />;
    case "md": return <MiaoDian {...credentials} />;
    case "hw": return <HuaWuYu {...credentials} />;
    case "ww": return <WitsWagers {...credentials} />;
    case "camel": return <iframe title="骆驼大赛" key={credentials.code} src="/camel.html?party=1" style={{width:"100%",height:"100%",display:"block",border:0}} onLoad={e=>e.currentTarget.contentWindow?.postMessage({camel:credentials},location.origin)} />;
    case "tc": return <Tucano {...credentials} />;
    case "hm": return <Suspense fallback={null}><Harmonies {...credentials} /></Suspense>;
    case "az": return <Suspense fallback={null}><Azul {...credentials} /></Suspense>;
    case "ps": return <Presages {...credentials} />;
    case "nn": return <NightNinja {...credentials} />;
    case "hd": return <CriminalDance {...credentials} />;
    case "fv": return <Flip7V {...credentials} />;
    case "fl": return <Flip7 {...credentials} />;
    case "dd": return <DoodleDash {...credentials} />;
    case "ll": return <LoveLetter {...credentials} />;
    case "ca": return <Suspense fallback={null}><Cascadia {...credentials} /></Suspense>;
    case "pkm": return <Suspense fallback={null}><PokemonSplendor {...credentials} partyHost={partyHost} partyLobby={pkmLobby} /></Suspense>;
    case "ek": return <Suspense fallback={null}><EkPreview {...credentials} /></Suspense>;
    case "rt": return <Suspense fallback={null}><RichTown {...credentials} /></Suspense>;
    case "scout": return <ScoutCircus {...credentials} />;
    case "di": return <DrawingImpostor {...credentials} />;
    case "avalon": return <ArthurGame mode="avalon" {...credentials} />;
    case "quest": return <ArthurGame mode="quest" {...credentials} />;
    case "dc": return <Decrypto {...credentials} />;
    case "sc": return <SoClover {...credentials} />;
    case "tw": return <Twins {...credentials} />;
    case "sp": return <Spots {...credentials} />;
    case "itb": return <ImTheBoss {...credentials} />;
    case "wt": return <Suspense fallback={null}><WitchTown {...credentials} /></Suspense>;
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
installSiteSound();
function mountSite(){if (!resumeIfDropped()) { watchRoom(); createRoot(document.getElementById("root")!).render(
  <CrashGuard>
  <ReceiptMount />
  <FeelToastHost />
  <UpdateBanner />
  <SettingsProvider>
    <Suspense fallback={null}>
    {invalidRoomInvitation(location.search) ? (
      <main className="lobby room-flow"><section className="setup"><h1>邀请链接无效</h1><p role="alert">房间号缺失或格式不正确，请向朋友索取新的邀请链接。</p><a href="/">返回游戏大厅</a></section></main>
    ) : q.has("party") ? (
      <PartyShell renderGame={renderPartyGame} />
    ) : q.get("view") === "un-art" ? (
      <UnoArtPreview />
    ) : q.get("view") === "mobile-preview" ? (
      <Suspense fallback={null}>
        <MobilePreview />
      </Suspense>
    ) : q.get("view") === "fx" ? (
      <FxPreview />
    ) : q.get("view") === "feel" ? (
      <FeelDemo />
    ) : q.get("view") === "props" ? (
      <Gallery />
    ) : q.get("game") === "tp" ? (
      <Suspense fallback={null}><Tale /></Suspense>
    ) : q.get("game") === "fa" ? (
      <Suspense fallback={null}><DrawingParty mode="fa" /></Suspense>
    ) : q.get("game") === "wt" ? (
      <Suspense fallback={null}>{q.has("mock") ? <WitchTownMock /> : <WitchTown />}</Suspense>
    ) : q.get("game") === "xb" ? (
      <Suspense fallback={null}><Xiabaiwang /></Suspense>
    ) : q.get("game") === "rose" ? (
      <Suspense fallback={null}><Rose /></Suspense>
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
    ) : q.get("game") === "lt" ? (
      <Suspense fallback={null}><LiarsTavern /></Suspense>
    ) : q.get("game") === "nm" ? (
      <Suspense fallback={null}><SixNimmt /></Suspense>
    ) : q.get("game") === "wm" ? (
      <Suspense fallback={null}><WordMahjong /></Suspense>
    ) : q.get("game") === "cb" ? (
      <Suspense fallback={null}><Cabo /></Suspense>
    ) : q.get("game") === "gm" ? (
      <Suspense fallback={null}><Splendor /></Suspense>
    ) : q.get("game") === "sd" ? (
      <Suspense fallback={null}><SplendorDuel /></Suspense>
    ) : q.get("game") === "cz" ? (
      <Suspense fallback={null}><Cz /></Suspense>
    ) : q.get("game") === "lc" ? (
      <Suspense fallback={null}><LaCuenta /></Suspense>
    ) : q.get("game") === "un" ? (
      <Suspense fallback={null}><Uno /></Suspense>
    ) : q.get("game") === "ww" ? (
      <Suspense fallback={null}><WitsWagers /></Suspense>
    ) : q.get("game") === "md" ? (
      <Suspense fallback={null}><MiaoDian /></Suspense>
    ) : q.get("game") === "hw" ? (
      <Suspense fallback={null}><HuaWuYu /></Suspense>
    ) : q.get("game") === "avalon" || q.get("game") === "quest" ? (
      <Suspense fallback={null}><ArthurGame mode={q.get("game") === "quest" ? "quest" : "avalon"} /></Suspense>
    ) : q.get("game") === "dc" ? (
      <Suspense fallback={null}><Decrypto /></Suspense>
    ) : q.get("game") === "sc" ? (
      <Suspense fallback={null}><SoClover /></Suspense>
    ) : q.get("game") === "sp" ? (
      <Suspense fallback={null}><Spots /></Suspense>
    ) : q.get("game") === "tw" ? (
      <Suspense fallback={null}><Twins /></Suspense>
    ) : q.get("game") === "ab" ? (
      <Suspense fallback={null}><Abraca /></Suspense>
    ) : q.get("game") === "aw" ? (
      <Suspense fallback={null}><AbracaWho /></Suspense>
    ) : q.get("game") === "ag" ? (
      <Suspense fallback={null}><Agricola /></Suspense>
    ) : q.get("game") === "ld" ? (
      <Suspense fallback={null}><Landmarks /></Suspense>
    ) : q.get("game") === "pq" ? (
      <Suspense fallback={null}><Petiquette /></Suspense>
    ) : q.get("game") === "tt" ? (
      <Suspense fallback={null}><TakeTime /></Suspense>
    ) : q.get("game") === "wl" ? (
      <Suspense fallback={null}><Woodland /></Suspense>
    ) : q.get("game") === "mq" ? (
      <Suspense fallback={null}><Mascarade /></Suspense>
    ) : q.get("game") === "fc" ? (
      <Suspense fallback={null}><FirstContact /></Suspense>
    ) : q.get("game") === "bw" ? (
      <Suspense fallback={null}><Millions /></Suspense>
    ) : q.get("game") === "wft" ? (
      <Suspense fallback={null}><WanderingTowers /></Suspense>
    ) : q.get("game") === "moa" ? (
      <Suspense fallback={null}><ModernArt /></Suspense>
    ) : q.get("game") === "mz" ? (
      <Suspense fallback={null}><Mz /></Suspense>
    ) : q.get("game") === "hg" ? (
      <Suspense fallback={null}><HalliGalli /></Suspense>
    ) : q.get("game") === "dy" ? (
      <Suspense fallback={null}><Collect /></Suspense>
    ) : q.get("game") === "fn" ? (
      <Suspense fallback={null}><Cubirds /></Suspense>
    ) : q.get("game") === "sky" ? (
      <Suspense fallback={null}><SkyTeam /></Suspense>
    ) : q.get("game") === "ed" ? (
      <Suspense fallback={null}><EternalDecks /></Suspense>
    ) : q.get("game") === "gd" ? (
      <Suspense fallback={null}><Guandan /></Suspense>
    ) : q.get("game") === "mb" ? (
      <Suspense fallback={null}><Mindbug /></Suspense>
    ) : q.get("game") === "ct" ? (
      <Suspense fallback={null}><Catan /></Suspense>
    ) : q.get("game") === "mt" ? (
      <Suspense fallback={null}><Muffin /></Suspense>
    ) : q.get("game") === "tg" ? (
      <Suspense fallback={null}><TheGang /></Suspense>
    ) : q.get("game") === "bb" ? (
      <Suspense fallback={null}><BombBusters /></Suspense>
    ) : q.get("game") === "gc" ? (
      <Suspense fallback={null}><GoodCop /></Suspense>
    ) : q.get("game") === "lv" ? (
      <Suspense fallback={null}><LasVegas /></Suspense>
    ) : q.get("game") === "mi" ? (
      <Suspense fallback={null}><Miams /></Suspense>
    ) : q.get("game") === "gh" ? (
      <Suspense fallback={null}><GrandHotel /></Suspense>
    ) : q.get("game") === "cr" ? (
      <Suspense fallback={null}><CoffeeRush /></Suspense>
    ) : q.get("game") === "we" ? (
      <Suspense fallback={null}><Werewords /></Suspense>
    ) : q.get("game") === "uc" ? (
      <Suspense fallback={null}><Undercover /></Suspense>
    ) : q.get("game") === "jx" ? (
      <Suspense fallback={null}><JinxO /></Suspense>
    ) : q.get("game") === "nd" ? (
      <Suspense fallback={null}><NaodongScale /></Suspense>
    ) : q.get("game") === "nn" ? (
      <Suspense fallback={null}><NightNinja /></Suspense>
    ) : q.get("game") === "hd" ? (
      <Suspense fallback={null}><CriminalDance /></Suspense>
    ) : q.get("game") === "fv" ? (
      <Suspense fallback={null}><Flip7V /></Suspense>
    ) : q.get("game") === "fl" ? (
      <Suspense fallback={null}><Flip7 /></Suspense>
    ) : q.get("game") === "itb" ? (
      <Suspense fallback={null}><ImTheBoss /></Suspense>
    ) : q.get("game") === "sk" ? (
      <Suspense fallback={null}><SkullKing /></Suspense>
    ) : q.get("game") === "ps" ? (
      <Suspense fallback={null}><Presages /></Suspense>
    ) : q.get("game") === "ca" ? (
      <Suspense fallback={null}><Cascadia /></Suspense>
    ) : q.get("game") === "pkm" ? (
      <Suspense fallback={null}><PokemonSplendor /></Suspense>
    ) : q.get("game") === "ek" ? (
      <Suspense fallback={null}><EkPreview /></Suspense>
    ) : q.get("game") === "ll" ? (
      <Suspense fallback={null}><LoveLetter /></Suspense>
    ) : q.get("game") === "rt" ? (
      <Suspense fallback={null}><RichTown /></Suspense>
    ) : q.get("game") === "scout" ? (
      <Suspense fallback={null}><ScoutCircus /></Suspense>
    ) : q.get("game") === "di" ? (
      <Suspense fallback={null}><DrawingImpostor /></Suspense>
    ) : q.get("game") === "dd" ? (
      <Suspense fallback={null}><DoodleDash /></Suspense>
    ) : q.get("game") === "hm" ? (
      <Suspense fallback={null}><Harmonies /></Suspense>
    ) : q.get("game") === "az" ? (
      <Suspense fallback={null}><Azul /></Suspense>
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
    ) : q.get("view") === "public" ? (
      <HallNav />
    ) : q.get("view") === "status" ? (
      <SiteStatus />
    ) : q.get("view") === "feedback" ? (
      <FeedbackAdmin />
    ) : q.get("view") === "old-hall" ? (
      <GameLobby />
    ) : (
      <HallNav />
    )}
    </Suspense>
  </SettingsProvider>
  </CrashGuard>,
); }}
// Guests never wait for account checks. A known signed-in device gets a short bounded chance to load its own nickname before the existing room auto-seat code mounts.
if(accountPending()){let mounted=false;const finish=()=>{if(mounted)return;mounted=true;clearTimeout(timer);unsubscribe();mountSite();if(accountPending())setTimeout(()=>toast("账号仍在确认，可以先进入游戏；填写的昵称会在确认后同步","info",3500),0);};const unsubscribe=subscribeAccount(()=>{if(!accountPending())finish();});const timer=setTimeout(finish,1200);}else mountSite();
import "./board-visuals.css";
import "./mobile-game.css";
