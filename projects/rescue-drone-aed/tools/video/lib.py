import os
from PIL import Image,ImageDraw,ImageFont,ImageFilter
FD='/root/v/font/package/';W,H=1920,1080
NAVY=(20,35,57);ORG=(255,102,20);LIME=(222,251,23);WH=(255,255,255);SUB=(170,184,204);PAPER=(246,249,253);RED=(226,42,42)
def font(w,s):return ImageFont.truetype(FD+{4:'400Regular/NotoSansJP_400Regular.ttf',5:'500Medium/NotoSansJP_500Medium.ttf',7:'700Bold/NotoSansJP_700Bold.ttf',9:'900Black/NotoSansJP_900Black.ttf'}[w],int(s))
def T(d,x,y,t,s,w=7,f=WH,a='mm'):d.text((x,y),t,font=font(w,s),fill=f,anchor=a)
def bg(c=NAVY):return Image.new('RGB',(W,H),c)
def clear():return Image.new('RGBA',(W,H),(0,0,0,0))
def fit(im,bw,bh):r=min(bw/im.width,bh/im.height);return im.resize((max(1,int(im.width*r)),max(1,int(im.height*r))),Image.LANCZOS)
def shadow_text(im,items):
    """[(x,y,text,size,weight,color,anchor)] を影つきで重ねる"""
    sh=clear();d=ImageDraw.Draw(sh)
    for x,y,t,s,w,c,a in items:T(d,x,y+3,t,s,w,(0,0,0,190),a)
    sh=sh.filter(ImageFilter.GaussianBlur(9));im.alpha_composite(sh);im.alpha_composite(sh);d=ImageDraw.Draw(im)
    for x,y,t,s,w,c,a in items:T(d,x,y,t,s,w,c,a)
    return im
