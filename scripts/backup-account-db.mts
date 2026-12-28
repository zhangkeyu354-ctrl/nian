import { DatabaseSync, backup } from "node:sqlite";
import { chmodSync, mkdirSync, renameSync } from "node:fs";
import { dirname, resolve } from "node:path";
const [source,destination]=process.argv.slice(2);
if(!source||!destination||resolve(source)===resolve(destination))throw Error("用法：node --import tsx scripts/backup-account-db.mts <accounts.sqlite> <backup-file>");
mkdirSync(dirname(resolve(destination)),{recursive:true,mode:0o700});
const file=resolve(destination),temp=file+".tmp";
const db=new DatabaseSync(resolve(source),{readOnly:true});
try{await backup(db,temp);chmodSync(temp,0o600);renameSync(temp,file);}finally{db.close();}
