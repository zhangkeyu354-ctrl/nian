/** 雨夜的侦探室。四种灯光是分开渲染的图，叠在一起淡入淡出：台灯、月光、警灯红、日出。 */
export type Mood = "lamp" | "night" | "hush" | "red" | "siren" | "dawn";
const LIGHTS = ["lamp", "moon", "red", "dawn"] as const;
export function Scene({ mood = "lamp" }: { mood?: Mood }) {
  return <div className="cs-scene" data-mood={mood} aria-hidden="true">
    {LIGHTS.map((l) => <i key={l} className={"lit " + l} />)}
    <i className="rain" /><i className="shade" />
  </div>;
}
