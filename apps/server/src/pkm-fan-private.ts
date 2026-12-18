import {createHash} from "node:crypto";
import {existsSync,readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {installPrivateFanCatalog} from "../../../packages/splendor-pokemon/src/fan-catalog.ts";

/** 同人扩展卡表依据 Ethan9123/pokemon-splendor 17670cb7。卡表和美术的授权应按各自来源确认。
 * 只由服务器读取，不放进网页静态目录；玩家只看到桌面上明置的牌。 */
const BUNDLED = fileURLToPath(new URL("../data/pkm-fan-catalog.json", import.meta.url));

export function loadPkmPrivateFan(_host:string,_hasPublicUrl:boolean){
 const file=process.env.PKM_PRIVATE_FAN_CATALOG||BUNDLED;
 if(!existsSync(file))return;
 const input=JSON.parse(readFileSync(file,"utf8"));
 const checksum=createHash("sha256").update(JSON.stringify(input.entries)).digest("hex");
 if(input.revision!==checksum)throw Error("同人卡表指纹不符。");
 const test=process.env.PKM_FAN_TEST_FIXTURES==="1"&&process.env.NODE_ENV==="test";
 installPrivateFanCatalog(input,test);
}
