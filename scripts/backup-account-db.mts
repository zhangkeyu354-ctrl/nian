// Consistent SQLite snapshots via the native backup API. Never copy a live raw DB/journal.
import { DatabaseSync, backup } from "node:sqlite";
import { chmodSync, mkdirSync, mkdtempSync, renameSync, linkSync, rmSync, existsSync, openSync, fsyncSync, closeSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
const args=process.argv.slice(2),mode=args[0]?.startsWith("--")?args.shift():"--snapshot";
const [source,destination]=args;
const tables=["accounts","sessions","favorites","recent","history","history_revision","progress","deep_sea_progress","ca_scenario_progress"];
function check(file:string,expectNoSessions=false){
 const db=new DatabaseSync(file,{readOnly:true});
 try{
  const integrity=db.prepare("PRAGMA integrity_check").all();
  if(integrity.length!==1||integrity[0].integrity_check!=="ok"||db.prepare("PRAGMA foreign_key_check").all().length)throw Error("账号库完整性检查失败");
  const names=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r=>String(r.name)));
  if(tables.some(t=>!names.has(t)))throw Error("不是当前版本的账号数据库");
  if(expectNoSessions&&Number(db.prepare("SELECT count(*) AS n FROM sessions").get()?.n)!==0)throw Error("恢复副本仍有旧会话");
 }finally{db.close();}
}
if(!source||!["--snapshot","--check","--restore-copy"].includes(mode??"")||(mode!=="--check"&&(!destination||resolve(source)===resolve(destination))))throw Error("用法：node --import tsx scripts/backup-account-db.mts [--snapshot|--restore-copy] source.sqlite destination.sqlite；--check source.sqlite");
if(mode==="--check"){check(resolve(source));console.log("账号库完整性校验通过");}
else{
 const file=resolve(destination!);
 // A recovery copy must be fresh staging, never overwrite a current live account DB.
 if(mode==="--restore-copy"&&existsSync(file))throw Error("恢复目标必须是尚不存在的临时副本");
 mkdirSync(dirname(file),{recursive:true,mode:0o700});
 const staging=mkdtempSync(join(dirname(file),".accounts-stage-")),temp=join(staging,"snapshot.sqlite");
 const db=new DatabaseSync(resolve(source),{readOnly:true});
 try{
  await backup(db,temp);
  if(mode==="--restore-copy"){
   const restored=new DatabaseSync(temp);
   try{restored.exec("PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA synchronous=FULL; BEGIN IMMEDIATE; DELETE FROM sessions; COMMIT;");}finally{restored.close();}
  }
  check(temp,mode==="--restore-copy");chmodSync(temp,0o600);
  const fd=openSync(temp,"r+");try{fsyncSync(fd);}finally{closeSync(fd);}
  if(mode==="--restore-copy")linkSync(temp,file);else renameSync(temp,file);
  // Directory fsync is supported on Linux; Windows may reject it without affecting atomic rename.
  try{const dir=openSync(dirname(file),"r");try{fsyncSync(dir);}finally{closeSync(dir);}}catch{}
  console.log(mode==="--restore-copy"?"恢复副本已验证，旧会话已清空":"一致性快照已验证");
 }finally{db.close();rmSync(staging,{recursive:true,force:true});}
}
