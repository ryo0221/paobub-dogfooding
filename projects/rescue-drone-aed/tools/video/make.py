import json,subprocess,sys,os
from concurrent.futures import ProcessPoolExecutor as TP
from PIL import Image
os.chdir('/root/v/e');sys.path.insert(0,'.')
from visuals import V
from scenes import SCENES
T=json.load(open('timing.json'));FPS=30
for d in('seg','scene'):os.makedirs(d,exist_ok=True)
ENC=['-c:v','libx264','-crf','17','-preset','veryfast','-pix_fmt','yuv420p']
def segs(s):
    c=T[s]['cues'];D=T[s]['dur'];v=V[s];o=[]
    for i,(ci,k,a) in enumerate(v):
        st=0 if i==0 else c[ci][0]-.15;e=D if i+1==len(v) else c[v[i+1][0]][0]-.15
        o.append((round(st*FPS),round(e*FPS),k,a))
    return o
def one(j):
    n,out,k,a=j
    src=[f'img/{a}.png'] if k=='img' else ['../src/'+a[0]]+([f'img/{a[4]}.png'] if a[4] else [])
    key=repr(j)+''.join(str(os.path.getmtime(f)) for f in src)
    if os.path.exists(out) and os.path.exists(out+'.key') and open(out+'.key').read()==key:return
    draw(n,out,k,a);open(out+'.key','w').write(key)
def draw(n,out,k,a):
    if k=='img':
        im=Image.open(f'img/{a}.png').convert('RGB');W,H=im.size
        p=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1920x1080','-r','30','-i','-',*ENC,out],stdin=subprocess.PIPE)
        for f in range(n):
            t=f/max(1,n-1);t=t*t*(3-2*t);z=1+.03*t;w,h=W/z,H/z;x=(W-w)/2;y=(H-h)/2
            p.stdin.write(im.transform((1920,1080),Image.EXTENT,(x,y,x+w,y+h),Image.BICUBIC).tobytes())
        p.stdin.close();p.wait();return
    f,st,sp,crop,ov=a
    vf=(f'crop={crop},' if crop else '')+f'setpts=(PTS-STARTPTS)/{sp},scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x142339,fps=30,format=yuv420p,tpad=stop_mode=clone:stop_duration={n/30+1}'
    c=['ffmpeg','-loglevel','error','-y','-ss',str(st),'-i','../src/'+f]
    if ov:c+=['-loop','1','-r','30','-i',f'img/{ov}.png','-filter_complex',f'[0:v]{vf}[a];[1:v]format=rgba,fade=t=in:st=0.3:d=0.5:alpha=1[o];[a][o]overlay=shortest=0,format=yuv420p[v]','-map','[v]']
    else:c+=['-vf',vf]
    subprocess.run(c+['-frames:v',str(n),'-an',*ENC,out],check=True)
if __name__!='__main__':sys.exit()
only=sys.argv[1:];jobs=[];L=[]
for s,_,_ in SCENES:
    if only and s not in only:continue
    ps=[]
    for i,(a,b,k,g) in enumerate(segs(s)):
        o=f'seg/{s}_{i}.mp4';jobs.append((b-a,o,k,g));ps.append(o);print(s,i,g,round((b-a)/30,1))
    L.append((s,ps))
with TP(3) as e:list(e.map(one,jobs))
for s,ps in L:
    open(f'seg/{s}.txt','w').write(''.join(f"file '/root/v/e/{p}'\n" for p in ps))
    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','concat','-safe','0','-i',f'seg/{s}.txt','-i',f'audio/{s}.wav','-c:v','copy','-c:a','aac','-b:a','192k','-ar','48000','-shortest',f'scene/{s}.mp4'],check=True)
