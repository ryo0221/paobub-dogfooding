import sys;sys.path.insert(0,'/root/v/e');from lib import *
import glob,subprocess
fs=sorted(f for f in glob.glob('/root/v/iter/*.png') if os.path.basename(f)[:6]<'072500');n=len(fs);sel=fs[::4][:189];C,R=16,9;cw,ch=120,120
C,R=12,8;cw,chh=160,134
cv=bg((250,251,253));N=210;p=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1920x1080','-r','30','-i','-','-c:v','libx264','-crf','17','-preset','veryfast','-pix_fmt','yuv420p','/root/v/src/montage.mp4'],stdin=subprocess.PIPE)
k=0
for f in range(N):
    t=min(len(sel),int((f/(N-25))**1.15*len(sel)) if f<N-25 else len(sel))
    while k<t:
        im=Image.open(sel[k]).convert('RGB');im=fit(im,cw-8,chh-8);i=k%(C*R);x=(i%C)*cw;y=(i//C)*chh+4;cv.paste((250,251,253),(x,y,x+cw,y+chh));cv.paste(im,(x+(cw-im.width)//2,y+(chh-im.height)//2));k+=1
    o=cv.copy();d=ImageDraw.Draw(o);d.rounded_rectangle([620,360,1300,640],28,fill=NAVY);T(d,960,430,'AIが描いて、見て、直した絵',36,7);T(d,960,545,f'{int(k/len(sel)*n)} 枚',120,9,LIME);p.stdin.write(o.tobytes())
p.stdin.close();p.wait()
A=Image.open(glob.glob('/root/v/iter/055559-2f455338*')[0]).convert('RGB');B=Image.open(glob.glob('/root/v/iter/055649-20867f9e*')[0]).convert('RGB')
im=bg((250,251,253));d=ImageDraw.Draw(im)
for x,a,t,c in((40,A,'胴体から、あるはずのない とがった板',RED),(980,B,'自分で気づいて、直した',(15,130,80))):
    a=fit(a,900,640);im.paste(a,(x+(900-a.width)//2,150+(640-a.height)//2));T(d,x+450,90,t,42,9,c)
im.save('/root/v/e/img/visor.png')
