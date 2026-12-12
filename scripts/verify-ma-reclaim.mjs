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
  // 2026-12-12：本人在线时不再弹框，直接告诉申请人名字被占用
  const result=await onlineProbe.timeout(3000).emitWithAck('ma:claim',{code,name:' rj '});
  assert.equal(result.ok,false);
  assert.match(result.error,/正在线上/);
  await g.waitForTimeout(300);
  assert.equal(await g.getByRole('alertdialog').count(),0);
} finally { onlineProbe.disconnect(); }
await h.getByTestId('ma-start').tap();
await g.locator('.ma-order').waitFor();
await h.close();
await g.evaluate(key=>localStorage.removeItem(key),key);await g.reload();
await g.getByRole('button',{name:/我是 RJ/}).tap();await g.getByText('等待房主确认是你本人').waitFor();
assert.equal(await g.evaluate(key=>localStorage.getItem(key),key),null);
h=await a.newPage();await h.goto(room);
const dialog=h.getByRole('alertdialog');
await dialog.getByRole('button',{name:'拒绝'}).tap();await g.getByText('房主未同意').first().waitFor();
await g.getByRole('button',{name:/我是 RJ/}).tap();await g.getByText(/1 分钟后再试/).first().waitFor();await g.waitForTimeout(61000); // 被拒后冷却 1 分钟
await g.getByRole('button',{name:/我是 RJ/}).tap();await dialog.getByRole('button',{name:'同意'}).tap();
await g.locator('.ma-order').waitFor();const fresh=await g.evaluate(key=>localStorage.getItem(key),key);
assert(fresh && fresh!==old);
const probe=io(url); try {const reply=await probe.timeout(3000).emitWithAck('ma:join',{code,token:old});assert.equal(reply.snapshot.mySeat,null);}finally{probe.disconnect();}
console.log('PASS: MA two contexts: online seat never prompted, active game, nobody online, deny, approve, old token invalid');
}finally{await b.close()}
