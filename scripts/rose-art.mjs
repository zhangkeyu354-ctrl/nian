// Three inks on paper. Each portrait has its own silhouette and cut marks.
import { writeFileSync } from "node:fs";
const ink = "#191723",
  paper = "#ffecc8",
  red = "#d83330";
const path = (d, c = ink) => '<path fill="' + c + '" d="' + d + '"/>';
const turn = (s, t) => '<g transform="' + t + '">' + s + "</g>";
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const radial = (n, s) =>
  repeat(n, (i) => turn(s, "rotate(" + (360 * i) / n + ")"));
const petal = path("M-26-19L-21-39 -6-48 13-45 25-31 25-19 9-29 -9-30Z", paper);
const flower =
  '<circle r="46" fill="' +
  ink +
  '"/>' +
  radial(
    5,
    petal.replace("<path", '<path stroke="' + ink + '" stroke-width="2.6"'),
  ) +
  turn(
    radial(
      4,
      path("M-18-7L-12-22 6-26 17-19 19-6 9-12 -6-15Z", paper).replace(
        "<path",
        '<path stroke="' + ink + '" stroke-width="1.8"',
      ),
    ),
    "rotate(30)",
  ) +
  path("M-10-2L-4-10 9-6 12 3 3 11 -5 7 4 3 1-3Z", paper);
const blade =
  path("M0-93L13 8 5 20H29L31 29H5L8 59H-8L-5 29H-31L-29 20H-5L-13 8Z", paper) +
  path("M0-86L9 7 0 17Z");
const star = path("M0-15L3-3 11 0 3 3 0 15-3 3-11 0-3-3Z", paper);
const eye =
  path("M-24-6L18-3 29-10 16 6 4 8Z") +
  path("M-12-3H-3L-1 3Z", paper) +
  path("M9-3H16L11 2Z", paper);
const fringe = repeat(8, (i) =>
  path("M" + (18 + i * 7) + " 252l" + (15 + i * 2) + " -64 -3 39Z", red),
);
const face =
  path(
    "M64 89L125 56 143 98 154 123 142 124 141 135 133 139 141 141 132 157 108 155 105 187 68 168 84 135Z",
    paper,
  ) +
  turn(eye, "translate(127 105) scale(.58)") +
  path("M119 133L142 134 135 141Z", red);
const portraits = [
  path("M-8 275L20 143 56 54 122 33 155 87 116 130 212 228V270Z") +
    face +
    path(
      "M15 215Q73 156 51 90L36 35 76 62 86 18 102 59 153 31 138 80Q79 74 94 144L78 183Z",
    ) +
    path("M59 53L87 71 92 40 97 70 135 51 115 74 69 73Z", red) +
    fringe +
    turn(flower, "translate(129 198) scale(.84)"),
  path("M8 270L45 164 59 112 40 66 93 8 140 42 154 92 118 152 213 245V280Z") +
    face +
    path("M50 73L98 18 142 78 62 109Z") +
    path("M96 31L87 83 97 99 104 72 128 62 104 63Z", paper) +
    path("M89 123L131 151 160 145 133 204 85 154 110 188 65 151Z", paper) +
    fringe,
  path("M-6 270L22 98Q57 1 134 52L169 94 135 94 113 166 192 273Z") +
    face +
    path("M11 178L47 82 113 52 163 92 113 88 76 154 111 213 47 144Z") +
    fringe +
    path(
      "M144 260V196H164V260M153 191Q132 182 161 148Q154 168 166 175Q171 189 153 191",
      paper,
    ) +
    turn(star, "translate(156 127) scale(.55)"),
  path("M-6 264L26 169 59 149 51 79 90 45 150 63 170 128 133 166 126 264Z") +
    path("M26 136Q-7 2 108 19L145 55 88 44 38 77 55 47Z") +
    path(
      "M74 92L158 82 109 101 174 96 140 151 89 122 139 134 147 118Z",
      paper,
    ) +
    path("M25 182L70 153 111 201 69 167Z", red) +
    fringe +
    turn(blade, "translate(156 184) rotate(11) scale(1.37)"),
  path(
    "M0 260L44 140 32 71 11 30 80 63 115 53 180 26 149 95 147 138 205 260Z",
  ) +
    path("M40 76L100 103 160 72 131 121 100 153 69 122Z", paper) +
    turn(eye, "translate(74 110) scale(.72)") +
    turn(eye, "translate(126 110) scale(-.72 .72)") +
    path("M84 127L100 119 119 126 100 159Z", red) +
    turn(blade, "translate(92 205) rotate(48)") +
    turn(blade, "translate(108 205) rotate(-48)"),
  path("M0 260L25 102 115 17 131 57 193 97 137 91 125 152 201 255Z") +
    path("M70 102L147 96 164 129 97 118 84 149Z", paper) +
    turn(eye, "translate(123 108) scale(.65)") +
    fringe +
    turn(blade, "translate(127 195) rotate(65) scale(.84)"),
  path(
    "M-10 230Q27 215 36 101Q45 15 116 42L170 103 144 92Q127 181 199 230L138 198 156 240 97 200 74 241 48 206Z",
    paper,
  ) +
    path(
      "M69 113L90 96 82 135ZM110 117L129 93 124 131ZM48 187L64 149 57 187 78 209Z",
    ),
  turn(flower, "translate(100 130) scale(1.75)"),
  turn(blade, "translate(100 125) rotate(35) scale(1.4)"),
  turn(
    radial(12, path("M0-86L14-59 0-20-14-59Z")) + flower,
    "translate(100 130)",
  ),
];
function write(id, w, h, body) {
  writeFileSync(
    "apps/web/public/assets/rose/" + id + ".svg",
    `<svg xmlns="http://www.w3.org/2000/svg" ${["garden","bough","fillet"].includes(id) ? 'preserveAspectRatio="none" ' : ""}viewBox="0 0 ${w} ${h}">${body}</svg>`,
  );
}
portraits.forEach((s, i) =>
  write(
    i,
    200,
    260,
    `<rect width="200" height="260" fill="${i === 6 || i === 8 ? ink : red}"/>` +
      turn(
        radial(27, path("M-1-82L1-80 4-180Z", i === 6 ? red : paper)),
        "translate(100 120)",
      ) +
      s,
  ),
);
const thorns = path(
  "M-326 205Q-249 55-65 102Q-227 49-320 142ZM-242 110L-262 54 -207 99M-160 94L-117 49 -129 94M-263 126L-196 137 -236 110Z",
);
const rays = radial(43, path("M-2-161L1-155 23-428Z", ink));
const ring = radial(40, path("M-1-155L1-155 0-138Z", red));
const garden = thorns + turn(thorns, "scale(-1 1)");
const center = (body) => turn(body, "translate(320 235)");
const backdrop =
  `<rect width="640" height="480" fill="${red}"/>` +
  center(rays + '<circle r="159" fill="' + ink + '"/>' + ring + garden);
const foreground =
  center(
    turn(flower, "rotate(-12) scale(2.36)") +
      turn(star, "translate(128 -22)") +
      turn(star, "translate(-126 22)"),
  ) + path("M0 425L224 370 307 456 414 378 640 419V480H0Z");
const left = center(turn(blade, "rotate(38) scale(2.65)")),
  right = center(turn(blade, "rotate(-38) scale(2.65)"));
write("stage", 640, 480, backdrop + left + right + foreground);
write("sky", 640, 480, backdrop);
write("left", 640, 480, left);
write("right", 640, 480, right);
write("bloom", 640, 480, foreground);
write("petal", 60, 60, path("M4 6Q46 4 53 19L39 45 13 56 23 33Z", paper));
write(
  "seal",
  200,
  200,
  turn(
    '<circle r="98" fill="#a74b32"/><circle r="94" fill="#ffcb66"/><circle r="84" fill="#9a3c29"/><circle r="80" fill="#f1a43b"/>' +
      radial(36, path("M-2-78L2-78 0-65Z", "#993526")) +
      turn(flower, "scale(1.27)")
        .replaceAll(paper, "#ffe28b")
        .replaceAll(ink, "#963927"),
    "translate(100 100)",
  ),
);
write(
  "wings",
  640,
  480,
  turn(
    radial(36, path("M-1-95L2-100 10-460Z", red)) +
      thorns.replaceAll(ink, red) +
      turn(thorns.replaceAll(ink, red), "scale(-1 1)"),
    "translate(320 200)",
  ),
);
// Original cut-paper logotype. Each ideogram is drawn on a 100-unit em.
const title = [
  "M46 2L29 26M13 86V25L84 22V85M36 24L35 86M59 24L58 86M1 87H98",
  "M35 2L23 46L87 43L80 89L55 85M33 21L92 16M3 68L66 64",
  "M7 16L87 12L82 90L55 84M52 14Q49 66 6 91M14 33L69 67",
  "M33 3L23 23M11 94L10 25L40 23V85H12M11 54L39 52M69 3L48 42M61 22L91 19L86 91L64 86M57 45L74 65",
  "M49 3L31 24M14 95L13 26L85 21L83 94M14 54L84 51M14 86H83",
  "M4 13H95M29 3V23M70 3V23M14 30H86M50 21V48M2 48H98M17 35L28 47M83 35L72 47M12 96V58H88V96M12 91H88M33 69H67V81H33Z",
  "M3 10H97M29 0V20M71 0V20M4 40L22 26M3 64L23 46M15 55V98M32 28V41H60V28M46 23V41M28 51H61M30 61H58M29 95Q38 89 37 71H54V89L64 83M79 24L65 56M74 40H97M90 40Q88 79 63 96M72 53Q75 81 98 95",
];
const lettering = title
  .map(
    (d, i) =>
      '<path stroke-width="' +
      [10, 11, 12, 10, 13, 7, 7][i] +
      '" transform="translate(' +
      (i * 105 + 9) +
      " " +
      [8, 10, 5, 13, 6, 7, 5][i] +
      ') skewX(-3)" d="' +
      d +
      '"/>',
  )
  .join("");
write(
  "title",
  750,
  118,
  '<g fill="none" stroke-linejoin="bevel"><g stroke="' +
    red +
    '" transform="translate(3 7)">' +
    lettering +
    '</g><g stroke="' +
    paper +
    '">' +
    lettering +
    "</g></g>",
);
// Small repeating, static paper grain. Never animate the filter.
write(
  "paper",
  156,
  156,
  '<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".61" numOctaves="3" seed="27" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="156" height="156" filter="url(#grain)"/>',
);
// Carved rose boughs. The four corners print from the same block.
const gild='#d69962', soot='#150f1a', carmine='#ad2634'
const leaf=path('M0 0Q12-23 28-24L26-20 48-24 43-19 74-17Q53-7 49 1L49-3Q32 12 24 10L26 6Q12 9 0 0',carmine)+path('M0 1Q26-11 65-16L20-5Z',soot)+repeat(7,j=>path('M'+(12+j*5)+' '+(-3-j)+'l'+(j+4)+' -'+(13-j)+' -2 9Z',soot))
const printRose=(x,y,s,r)=>turn(path('M-14-41L-64-57 -43-11 -73 9 -32 23 -41 62 3 38 49 60 37 20 74-6 39-18 45-59Z',soot)+flower.replaceAll(paper,red).replaceAll(ink,soot)+path('M-42-16L-21-42 -4-48 -19-37Z',gild),'translate('+x+' '+y+') rotate('+r+') scale('+s+')')
const branch=path('M0 346Q80 123 338 0L208 0 180 38 179 20 104 78 77 49 79 116 31 161 18 128 0 203Z',soot)+repeat(9,j=>turn(leaf,'translate('+(9+2.8*j*j)+' '+(304-32*j)+') rotate('+(-75+j*12)+') scale('+(1.3-j*.045)+')'))+repeat(6,j=>turn(leaf,'translate('+(12+5*j*j)+' '+(220-32*j)+') scale(-1 1) rotate(79)'))+printRose(77,130,1.18,-16)+printRose(164,55,.82,15)+printRose(22,235,.58,-30)+turn(star,'translate(128 92)')+turn(star,'translate(38 205) scale(.7)')
const mirrored=b=>b+turn(b,'translate(1000 0) scale(-1 1)')
const edge=mirrored(branch)
const ellipse=(rx,ry,c,w,attr='')=>'<ellipse cx="500" cy="400" rx="'+rx+'" ry="'+ry+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" '+attr+'/>'
const border=ellipse(450,328,soot,52)+ellipse(460,337,gild,2)+ellipse(452,329,'#742b2e',12)+ellipse(452,329,gild,8,'stroke-dasharray="1 8"')+ellipse(440,317,gild,3)+ellipse(426,304,'#a4503d',2)
const wheel=turn(radial(48,path('M-1-168L0-300 4-275Z','#8a3439')+path('M0-262L4-252 0-243 -4-252Z','#b45845')),'translate(500 400) scale(1.37 1)')
const field='<ellipse cx="500" cy="400" rx="450" ry="330" fill="#531e2a"/>'+wheel+border+edge+turn(edge,'translate(0 800) scale(1 -1)')
write('garden',1000,800,field)
write('bough',1000,800,edge+turn(edge,'translate(0 800) scale(1 -1)'))
write('rosette',160,160,printRose(80,80,1,0))
write('sun',300,300,turn(radial(24,path('M0-98L4-113 0-147 -4-113Z',gild)+path('M8-98L14-117 16-100Z',red)),'translate(150 150)'))
write('fillet',200,290,'<rect x="6" y="6" width="188" height="278" rx="3" fill="none" stroke="'+paper+'" stroke-width="1.6"/>'+repeat(4,i=>turn(path('M0 0H36L12 7 7 12 0 36ZM16 11L21 16 16 21 11 16Z',paper),'translate('+(i%2?194:6)+' '+(i>1?284:6)+') scale('+(i%2?-1:1)+' '+(i>1?-1:1)+')')))
