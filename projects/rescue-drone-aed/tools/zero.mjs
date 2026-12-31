import {open,rec,tap,browser} from './rec.mjs';const {ctx,p}=await open('mizuno','/t/mission');await p.getByText('受け入れ済み').first().waitFor({timeout:60000}).catch(()=>console.log('no48'));await p.waitForTimeout(3000);
await rec('zero',p,async(p,m)=>{await p.mouse.move(700,400);await p.waitForTimeout(1500);for(const t of ['機体','電装と飛行性能','運用','導入の提案']){await tap(p,p.locator('aside,nav').getByText(t,{exact:true}).last());m(t);await p.waitForTimeout(3200)}
await p.screenshot({path:'/root/v/shots/zero.png'})});
await ctx.close();await (await browser()).close();

