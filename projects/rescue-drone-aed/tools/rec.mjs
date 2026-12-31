// 画面を CDP の screencast で撮る。rec(name, who, path, fn)
import { login } from './pb.mjs'; import { createRequire } from 'node:module'; import { mkdirSync, rmSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const { chromium } = createRequire('/home/user/paobub/package.json')('playwright');
export const {P}=JSON.parse((await import('node:fs')).readFileSync('/root/sh/ids.json'));
export const base=`http://127.0.0.1:4840/r/${P}`;
let b; export const browser=async()=>b??=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
export async function open(who,path){const B=await browser();const [name,value]=(await login(`${who}@soraaed.example`)).split('=');
 const ctx=await B.newContext({viewport:{width:1600,height:900},deviceScaleFactor:1.2,locale:'ja-JP',timezoneId:'Asia/Tokyo'});
 await ctx.addCookies([{name,value,domain:'127.0.0.1',path:'/'}]);
 await ctx.addInitScript(()=>{const f=()=>{if(document.getElementById('__cur'))return;const c=document.createElement('div');c.id='__cur';c.style.cssText='position:fixed;left:-50px;top:-50px;z-index:2147483647;pointer-events:none;width:26px;height:26px;transition:left .05s linear,top .05s linear';c.innerHTML='<svg viewBox="0 0 24 24" width="26"><path d="M4 2l15 12-7 1 4 7-3 1.500-4-7-5 5z" fill="#111" stroke="#fff" stroke-width="1.500"/></svg>';document.documentElement.appendChild(c);addEventListener('mousemove',e=>{c.style.left=e.clientX-4+'px';c.style.top=e.clientY-2+'px'},true);addEventListener('mousedown',e=>{const r=document.createElement('div');r.style.cssText=`position:fixed;left:${e.clientX-18}px;top:${e.clientY-18}px;width:36px;height:36px;border-radius:50%;background:rgba(79,70,229,.35);z-index:2147483646;pointer-events:none;transition:all .5s`;document.documentElement.appendChild(r);setTimeout(()=>{r.style.transform='scale(1.6)';r.style.opacity='0'},60);setTimeout(()=>r.remove(),700)},true)};document.addEventListener('DOMContentLoaded',f)});
 const p=await ctx.newPage();await p.goto(path.startsWith('http')?path:base+path);return {ctx,p};}
export async function rec(n,p,fn){const d=`/root/v/tmp-${n}`;rmSync(d,{recursive:true,force:true});mkdirSync(d,{recursive:true});
 const c=await p.context().newCDPSession(p);const fr=[];let i=0;
 c.on('Page.screencastFrame',f=>{const nm=`${d}/${String(i++).padStart(6,'0')}.jpg`;try{writeFileSync(nm,Buffer.from(f.data,'base64'))}catch{return}fr.push([nm,f.metadata.timestamp]);c.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>{});});
 const t0=Date.now()/1000;await c.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:1920,maxHeight:1080});
 const mark=(l)=>console.log(n,l,(Date.now()/1000-t0).toFixed(1));
 try{await fn(p,mark)}catch(e){console.log('ERR',n,e.message.slice(0,300))}
 const t1=Date.now()/1000;await c.send('Page.stopScreencast').catch(()=>{});
 let s='';fr.forEach(([f,t],k)=>{const e=k+1<fr.length?fr[k+1][1]:Math.max(t1,t+0.1);s+=`file '${f}'\nduration ${Math.max(0.001,e-(k?t:Math.min(t,t0))).toFixed(4)}\n`});if(!fr.length)return console.log('no frames');s+=`file '${fr.at(-1)[0]}'\n`;writeFileSync(d+'/l.txt',s);
 execFileSync('ffmpeg',['-loglevel','error','-y','-f','concat','-safe','0','-i',d+'/l.txt','-vf','scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=white,fps=30','-c:v','libx264','-crf','16','-preset','veryfast','-pix_fmt','yuv420p',`/root/v/src/${n}.mp4`]);
 rmSync(d,{recursive:true,force:true});console.log(n,'frames',fr.length,(t1-t0).toFixed(1)+'s');}

export async function glide(p,loc){await loc.scrollIntoViewIfNeeded();const b=await loc.boundingBox();await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:25});await p.waitForTimeout(250);}
export async function tap(p,loc){await glide(p,loc);await p.mouse.down();await p.mouse.up();}
