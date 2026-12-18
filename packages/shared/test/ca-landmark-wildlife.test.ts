import { describe, expect, it } from "vitest";
import { wildlifeScore, type Animal, type Cell, type Habitat } from "../src/ca/engine.ts";
import { DIRECTIONS } from "../src/ca/hex.ts";
import { CARD_TEXT } from "../src/ca/scoring-reference.ts";
import type { ExtraLetter } from "../src/ca/extra-wildlife.ts";
import { LANDMARK_CARDS } from "../src/ca/landmark-cards.ts";

function cell(q: number, r: number, animal: Animal | null, edge: Habitat | TileEdges = "mountain"): Cell {
  const edges: TileEdges = typeof edge === "string" ? [edge, edge, edge, edge, edge, edge] : edge;
  return { q, r, animal, rotation: 0, tile: { id: q + ":" + r, edges, allows: [animal ?? "fox"], keystone: true } };
}
type TileEdges = Cell["tile"]["edges"];
const row = (n: number, a: Animal, offset = 0, r = 0, h: Habitat = "mountain") =>
  Array.from({ length: n }, (_, i) => cell(offset + i, r, a, h));
const at = (a: Animal, coords: number[][], h: Habitat = "mountain") => coords.map(([q, r]) => cell(q, r, a, h));
function card(a: Animal, l: ExtraLetter, board: Cell[], expectScore: number) {
  expect(CARD_TEXT[a][l].length).toBeGreaterThan(12);
  expect(wildlifeScore(board, a, l)).toBe(expectScore);
  // Rotation/mirror do not change wildlife configurations; rotate the tile too to preserve facing terrain edges.
  let rotated = board;
  for (let turn = 0; turn < 6; turn++) {
    rotated = rotated.map(x => ({...x, q:-x.r, r:x.q+x.r, rotation:(x.rotation+1)%6})).reverse();
    expect(wildlifeScore(rotated, a, l)).toBe(expectScore);
  }
}

describe("扩展动物计分卡 E–G（实体手册 p.5 与发布勘误）", () => {
  it("灰熊 E：没有地块的才是空地；六个空地块也不算空地", () => {
    const bare = cell(0, 0, "bear"), neighbours = DIRECTIONS.map(p => cell(p.q,p.r,null));
    card("bear", "E", [bare,...neighbours.slice(1)], 3);
    card("bear", "E", [bare,...neighbours], 0);
    card("bear", "E", [bare,cell(1,0,"bear")], 0);
  });
  it("灰熊 F：三只起且周围齐四物种", () => {
    const others = [cell(0,1,"elk"),cell(1,1,"salmon"),cell(3,0,"hawk"),cell(2,-1,"fox")];
    card("bear", "F", [...row(3,"bear"),...others], 12);
    card("bear", "F", [...row(3,"bear"),...others.slice(1)], 0);
    card("bear", "F", [...row(2,"bear"),...others], 0);
  });
  it("灰熊 G：独立对至少一格含森林；真卡首档5、末档29", () => {
    card("bear","G",[cell(0,0,"bear","forest"),cell(1,0,"bear")],5);
    card("bear","G",row(3,"bear",0,0,"forest"),0);
    card("bear","G",[0,4,8,12,16].flatMap(n=>row(2,"bear",n,0,"forest")),29);
  });
  it("马鹿 E：三只弯连而非直线或紧三角；四只连片不算", () => {
    const semi = (o: number) => at("elk", [[o,0],[o+1,0],[o+1,1]]);
    card("elk","E",semi(0),10);
    card("elk","E",[...semi(0),...semi(5),...semi(10)],33);
    card("elk","E",row(3,"elk"),0);
    card("elk","E",[...semi(0),cell(2,1,"elk")],0);
    card("elk","E",at("elk",[[0,0],[1,0],[0,1]]),0);
  });
  it("马鹿 F：紧三角13，一个相邻动物即使碰两鹿只扣1，别的鹿也扣1", () => {
    const trio=at("elk",[[0,0],[1,0],[0,1]]);
    card("elk","F",trio,13);
    card("elk","F",[...trio,cell(-1,1,"salmon"),cell(2,0,"elk")],11);
    card("elk","F",row(3,"elk"),0);
  });
  it("马鹿 G：菱形的草原可以在任意成员上，列队不是菱形", () => {
    const rhombus=[[0,0],[1,0],[0,1],[1,1]];
    for(let i=0;i<4;i++)card("elk","G",rhombus.map(([q,r],n)=>cell(q,r,"elk",i===n?"prairie":"forest")),14);
    card("elk","G",at("elk",rhombus),0);
    card("elk","G",row(4,"elk",0,0,"prairie"),12);
  });
  it("鲑鱼 E：两个相邻方向交替、允许镜像，七只不再加分", () => {
    const line=[[0,0],[1,0],[2,-1],[3,-1],[4,-2],[5,-2],[6,-3]];
    [2,5,9,13,17,21,21].forEach((pts,i)=>card("salmon","E",at("salmon",line.slice(0,i+1)),pts));
    card("salmon","E",at("salmon",line.map(([q,r])=>[q,-q-r])),21);
    card("salmon","E",row(4,"salmon"),0);
    card("salmon","E",at("salmon",[[0,0],[1,0],[0,1]]),0);
  });
  it("鲑鱼 F：同一群去重邻熊、不同鱼群可各数同一熊", () => {
    card("salmon","F",[...row(3,"salmon"),cell(0,1,"bear"),cell(1,1,"bear")],9);
    card("salmon","F",[cell(-1,0,"salmon"),cell(0,0,"bear"),cell(1,0,"salmon")],4);
    card("salmon","F",row(8,"salmon"),22);
  });
  it("鲑鱼 G：长群基础分封14，群内所有河流地块另加", () => {
    const stream:TileEdges=["mountain","mountain","mountain","river","river","river"];
    card("salmon","G",Array.from({length:6},(_,i)=>cell(i,0,"salmon",i%2?stream:"forest")),17);
  });
  it("鵟鹰 E：两端各只看到对方；线中间另一只鹰会阻挡", () => {
    card("hawk","E",at("hawk",[[0,0],[2,0]]),7);
    card("hawk","E",at("hawk",[[0,0],[2,0],[4,0]]),0);
    card("hawk","E",at("hawk",[[0,0],[2,0],[3,4],[5,4]]),14);
  });
  it("鵟鹰 F：相邻的狐挡住更远的狐；以 7+ 的 25 封顶", () => {
    card("hawk","F",[cell(0,0,"hawk"),cell(1,0,"fox"),cell(3,0,"fox")],0);
    card("hawk","F",[cell(0,0,"hawk"),cell(3,0,"fox")],2);
    const flock=Array.from({length:8},(_,i)=>[cell(0,4*i,"hawk"),cell(2,4*i,"fox")]).flat();
    card("hawk","F",flock.slice(0,12),18);
    card("hawk","F",flock,25);
  });
  it("鵟鹰 G：中间格所含的地形计、两端的不计；每只只能配一对", () => {
    const pair=[cell(0,0,"hawk","river"),cell(3,0,"hawk","wetland")];
    card("hawk","G",[...pair,cell(1,0,null,"mountain"),cell(2,0,null,"prairie")],0);
    const mixed:TileEdges=["mountain","mountain","mountain","forest","forest","forest"];
    card("hawk","G",[...pair,cell(1,0,null,mixed),cell(2,0,null,"prairie")],7);
    const line=Array.from({length:10},(_,i)=>i%3===0?cell(i,0,"hawk"):cell(i,0,null,i%3===1?mixed:"prairie"));
    card("hawk","G",line,14);
  });
  it("赤狐 E：数动物而非地标，六邻动物4分、五邻动物2分", () => {
    const fox=cell(0,0,"fox"), others=DIRECTIONS.map(d=>cell(d.q,d.r,"elk"));
    card("fox","E",[fox,...others],4);
    const landmarkCell={...others[0],animal:null,landmark:LANDMARK_CARDS[0]};
    card("fox","E",[fox,landmarkCell,...others.slice(1)],2);
    card("fox","E",[fox,...others.slice(0,3)],0);
  });
  it("赤狐 F：恰两种为实体勘误的4分；一/三种为零", () => {
    const fox=cell(0,0,"fox");
    card("fox","F",[fox,cell(1,0,"elk"),cell(0,1,"bear")],4);
    card("fox","F",[fox,cell(1,0,"elk"),cell(0,1,"bear"),cell(-1,1,"hawk")],0);
    card("fox","F",[fox,cell(1,0,"elk"),cell(0,1,"elk")],0);
  });
  it("赤狐 G：只数邻牌的贴边地形；邻牌有没有动物不影响", () => {
    const stoneAndRiver:TileEdges=["mountain","mountain","mountain","river","river","river"];
    const fox=cell(0,0,"fox","forest");
    card("fox","G",[fox,cell(1,0,null,stoneAndRiver),cell(-1,0,"hawk",stoneAndRiver),cell(1,-1,null,"river")],2);
  });
});
