/** 身份色和每个目标的桌面底色。底色要和目标图分得开 */
import type { Role } from "../../../../packages/millions/src/data.ts";
export const COLOR: Record<Role, string> = {"brute":"#d79a22","acrobat":"#c33b2e","mentalist":"#2f62a3","driver":"#6b4491","tech":"#2c7c59","brain":"#c8622a","snitch":"#1f7f86","crook":"#b03a6b","mastermind":"#48525e"};
export const BG: Record<string, string> = {"first":"#2f5d73","county":"#55602a","city":"#3d3f78","rural":"#3b664f","national":"#7b2444","interstate":"#944a22","central":"#4a4f58","royal":"#1f5a62","vegas":"#5a2f72","knox":"#6e3c2c","violin":"#8b3f1f","egg":"#9a2436","car":"#37566b","crown":"#4b3479","mint":"#5d6b2c","venice":"#1f6570","bullion":"#4d4a55","stardust":"#2b3a7a","standard":"#7e4a1c","watch":"#723049"};
