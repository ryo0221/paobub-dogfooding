// talkask.mjs <clip> <phase> <askfile> <who:body>...
import {open,rec,browser} from './rec.mjs';import {execFileSync as X} from 'node:child_process';
const [n,ph,f,...ts]=process.argv.slice(2);const {ctx,p}=await open('mizuno','/t/'+ph);await p.waitForTimeout(5000);
await rec(n,p,async(p,mark)=>{await p.mouse.move(700,600);await p.waitForTimeout(1500);
 for(const t of ts){const i=t.indexOf(':');mark(t.slice(0,i));console.log(X('node',['a.mjs','talk',ph,t.slice(0,i),t.slice(i+1)]).toString().slice(0,160));await p.waitForTimeout(4500)}
 mark('ask');if(f!=='-')console.log(X('node',['a.mjs','ask',ph,'mizuno','@'+f]).toString().slice(0,300));await p.waitForTimeout(9000);await p.screenshot({path:`/root/v/shots/${n}.png`})});
await ctx.close();await (await browser()).close();
