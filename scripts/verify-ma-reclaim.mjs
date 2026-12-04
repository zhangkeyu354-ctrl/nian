import {chromium} from 'playwright'; import assert from 'node:assert/strict'; import {io} from 'socket.io-client';
const url=process.env.RECLAIM_TEST_URL ?? 'http://127.0.0.1:3238', b=await chromium.launch();
try{
const a=await b.newContext({viewport:{width:390,height:660},hasTouch:true}), d=await b.newContext({viewport:{width:390,height:660},hasTouch:true});
let h=await a.newPage();const g=await d.newPage();
await h.goto(url+'/?game=ma');await h.getByTestId('ma-create').tap();await h.waitForURL(/room=/);
const room=h.url(), code=new URL(room).searchParams.get('room'), key='ma-seat-'+code;
await h.getByTestId('ma-name').fill('房主');await h.getByTestId('ma-claim').tap();await h.getByTestId('ma-code').waitFor();
await g.goto(room);await g.getByTestId('ma-name').fill('RJ');await g.getByTestId('ma-claim').tap();await g.getByTestId('ma-code').waitFor();
const old=await g.evaluate(key=>localStorage.getItem(key),key);
const onlineProbe=io(url);
try {
  const result=await onlineProbe.timeout(3000).emitWithAck('ma:claim',{code,name:' rj '});
  assert.equal(result.pending,true);
  const original=g.getByRole('alertdialog');
  await original.getByText('有人用新设备认领你的座位，是你本人吗？').waitFor();
  const approved=new Promise(resolve=>onlineProbe.once('seat:reclaim-result',resolve));
  await original.getByRole('button',{name:'同意'}).tap();
  const replacement=await approved;
  assert(replacement.token && replacement.token!==old);
  await g.getByText('座位已在其他设备登录').waitFor();
  await g.evaluate(({key,token})=>localStorage.setItem(key,token),{key,token:replacement.token});
  await g.reload();
  await g.getByTestId('ma-code').waitFor();
} finally { onlineProbe.disconnect(); }
await h.getByTestId('ma-start').tap();
await g.locator('.ma-order').waitFor();
await h.close();
await g.evaluate(key=>localStorage.removeItem(key),key);await g.reload();
await g.getByRole('button',{name:/我是 RJ/}).tap();await g.getByText('等待房主或其他玩家上线确认').waitFor();
assert.equal(await g.evaluate(key=>localStorage.getItem(key),key),null);
h=await a.newPage();await h.goto(room);
const dialog=h.getByRole('alertdialog');
await dialog.getByRole('button',{name:'拒绝'}).tap();await g.getByText('房主未同意').waitFor();
await g.getByRole('button',{name:/我是 RJ/}).tap();await dialog.getByRole('button',{name:'同意'}).tap();
await g.locator('.ma-order').waitFor();const fresh=await g.evaluate(key=>localStorage.getItem(key),key);
assert(fresh && fresh!==old);
const probe=io(url); try {const reply=await probe.timeout(3000).emitWithAck('ma:join',{code,token:old});assert.equal(reply.snapshot.mySeat,null);}finally{probe.disconnect();}
console.log('PASS: MA two contexts: original device approved, active game, nobody online, deny, approve, old token invalid');
}finally{await b.close()}
