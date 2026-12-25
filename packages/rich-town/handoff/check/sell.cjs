// 防误点卖地：手指点地图时，正好落在弹出来的“卖给银行”“抵押”位置，地不能动；卖地要先问一句。
// 用法：PAGE=file:///…/试玩页.html node handoff/check/sell.cjs [截图目录]；CHROME 可指定浏览器路径
const {chromium}=require('playwright');(async()=>{const dir=process.argv[2],bad=[],ok=(v,n)=>{console.log(v?'✓':'✗',n);if(!v)bad.push(n)};
const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
for(const [w,h,n] of [[390,844,'竖屏'],[844,390,'横屏'],[1024,768,'平板']]){const c=await b.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,deviceScaleFactor:2}),p=await c.newPage();p.on('pageerror',e=>bad.push(n+' 报错 '+e.message));
await p.goto(process.env.PAGE);await p.waitForFunction(()=>window.T&&T.st&&T.st.world);await p.evaluate(()=>{T.st.frozen=true});await p.getByRole('button',{name:'开始',exact:true}).click();await p.evaluate(()=>{for(let i=0;i<60;i++)T.st.tick(.05)});
// 摆一块自己的三层楼；点地图任何地方都当作点到它
const t=await p.evaluate(()=>{const t=Object.keys(T.st.world.lot)[3];T.st.tap=()=>T.st.onTap(t,-1);window.put=()=>{T.s.props[t]={owner:0,lv:3,type:null};T.draw();document.getElementById('dlg').classList.remove('on')};put();return t});
const own=()=>p.evaluate(t=>{const q=T.s.props[t];return !!q&&q.owner===0&&!q.mort},t),head=()=>p.locator('#box h3').innerText(),btn=x=>p.locator('#box button',{hasText:x});
const spot=async x=>{await p.evaluate(()=>{put();T.st.tap()});const e=btn(x);if(await e.evaluate(e=>{const b=document.getElementById('box');return b.scrollHeight>b.clientHeight+1}))console.log('  （'+n+'窗口要往下滚才看得到按钮）');const r=await e.boundingBox();await p.evaluate(()=>put());return[r.x+r.width/2,r.y+r.height/2]};
for(const x of ['卖给银行','抵押，']){const [X,Y]=await spot(x);if(X>w||Y>h||X<0||Y<0)continue;
await p.touchscreen.tap(X,Y);await p.waitForTimeout(150);ok(await own()&&!/卖掉/.test(await head()),`${n} 点一下地图，手指下面是“${x}”`);
await p.evaluate(()=>put());await p.touchscreen.tap(X,Y);await p.waitForTimeout(60);await p.touchscreen.tap(X,Y);await p.waitForTimeout(150);ok(await own()&&!/卖掉/.test(await head()),`${n} 连点两下“${x}”`)}
// 正常卖：先问，先不卖，再卖掉
await p.evaluate(()=>{put();T.st.tap()});await p.waitForTimeout(400);await btn('卖给银行').tap();ok(await own()&&/要卖掉/.test(await head()),n+' 点卖给银行先问一句');if(dir)await p.screenshot({path:`${dir}/${n}.png`});
await p.waitForTimeout(400);await btn('先不卖').tap();ok(await own()&&!/要卖掉/.test(await head()),n+' 先不卖，回到地块');await p.waitForTimeout(400);await btn('卖给银行').tap();
await p.waitForTimeout(400);await p.evaluate(t=>{T.s.props[t].lv=2},t);await btn('卖掉，').tap();ok(await own()&&/2 层楼/.test(await p.locator('#box').innerText()),n+' 价钱变了再问一次');
const cash=await p.evaluate(()=>T.s.players[0].cash);await p.waitForTimeout(400);await btn('卖掉，').tap();await p.waitForTimeout(100);ok(!await own()&&await p.evaluate(()=>T.s.players[0].cash)>cash&&!await p.locator('#dlg.on').count(),n+' 卖掉，钱到账，窗口关上');await c.close()}
await b.close();if(bad.length){console.log('没通过：\n'+bad.join('\n'));process.exit(1)}console.log('通过')})()
