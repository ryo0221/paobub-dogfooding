// approve.mjs <録画名> <phase> <理由> [who]
import {open,rec,tap,browser} from './rec.mjs';const [n,ph,why,who='mizuno']=process.argv.slice(2);
const {ctx,p}=await open(who,'/t/'+ph);p.on('pageerror',e=>console.log('PAGEERR',e.message,(e.stack??'').slice(0,900)));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text().slice(0,400))});const B=p.getByRole('button',{name:/作業結果を確認/}).first();await B.waitFor({timeout:40000});await p.waitForTimeout(1500);
await rec(n,p,async(p,mark)=>{await p.mouse.move(800,500);await p.waitForTimeout(1500);await tap(p,B);const D=p.getByRole('dialog');const ok=D.getByRole('button',{name:'承認する',exact:true});await ok.waitFor({timeout:120000});mark('dialog');
 await p.screenshot({path:`/root/v/shots/${n}-1.png`});await p.waitForTimeout(3000);await p.mouse.move(1070,600,{steps:15});for(let i=0;i<10;i++){await p.mouse.wheel(0,260);await p.waitForTimeout(450)}
 const r=D.getByRole('textbox').last();await r.scrollIntoViewIfNeeded();await tap(p,r);await p.keyboard.type(why,{delay:60});await p.waitForTimeout(800);await p.screenshot({path:`/root/v/shots/${n}-2.png`});
 mark('approve');await tap(p,ok);await p.waitForTimeout(1500);const c=p.getByRole('dialog').getByRole('button',{name:/承認/});;
 await D.waitFor({state:'hidden',timeout:200000}).catch(()=>console.log('dialog stays'));mark('closed');console.log(p.url());await p.waitForTimeout(6000);console.log(p.url());await p.screenshot({path:`/root/v/shots/${n}-3.png`});});
await ctx.close();await (await browser()).close();
