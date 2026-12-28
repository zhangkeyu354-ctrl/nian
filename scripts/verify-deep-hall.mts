import {chromium} from 'playwright'
import {assertUiShot} from './screenshot-check.ts'
const browser=await chromium.launch()
try{
 const p=await browser.newPage({viewport:{width:390,height:844}})
 p.setDefaultTimeout(8000)
 await p.goto(process.env.DS_HOME??'http://127.0.0.1:3202/')
 const tile=p.getByTestId('cart-ds').first()
 await tile.scrollIntoViewIfNeeded()
 await tile.evaluate(t=>t.scrollIntoView({block:'center'}));await p.waitForTimeout(900)
 await assertUiShot(p,'docs/deep-sea/打磨联机/hall-live.png')
 await tile.click()
 await p.waitForTimeout(600)
 await assertUiShot(p,'docs/deep-sea/打磨联机/hall-entry.png')
 console.log(await p.getByTestId('open-ds').getAttribute("href"))
 await p.getByText('独立桌 · 2–5 人',{exact:true}).click()
 await p.getByText('2 人',{exact:true}).click()
 console.log(await p.locator('#gate p').innerText())
}finally{await browser.close()}
