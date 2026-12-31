import sys;sys.path.insert(0,'/root/v/e');from lib import *
import glob,json
O='/root/v/e/img/';
def sv(im,n):im.save(O+n+'.png')
L='la'
# 題
im=clear();g=Image.new('RGBA',(W,H),(8,16,32,70));im.alpha_composite(g);shadow_text(im,[(W//2,150,'119番から、',84,9,WH,'mm'),(W//2,275,'AEDが空を飛んでくる',122,9,WH,'mm'),(W//2,930,'要求の一言から、機体・回路・飛行計算・地図・提案書まで。PaoBub × GPT-6.3 Astra',36,5,LIME,'mm')]);sv(im,'o-title')
shadow_im=shadow_text(clear(),[(1080,330,'救急車が着くまで　全国平均',46,7,WH,L),(1080,395,'約9.6分',190,9,LIME,L),(1084,660,'総務省消防庁「救急・救助の現況」令和8年版（令和7年の実績）',26,5,WH,L)]);sv(shadow_im,'o-96')
sv(shadow_text(clear(),[(130,330,'市民がAEDで電気ショックをした人の',44,7,WH,L),(130,395,'1か月後の生存率',44,7,WH,L),(130,460,'53.6%',190,9,LIME,L),(134,725,'総務省消防庁「消防白書」令和7年版（心臓が原因・市民が目撃した例、令和6年の実績）',26,5,WH,L)]),'o-536')
# 3人と5工程
im=bg();d=ImageDraw.Draw(im);T(d,W//2,120,'ひとつの Project に、人3人とAI。工程は5つ',56,9)
for i,(n,r,c) in enumerate([('水野 遥','開発の責任者',(14,116,144)),('相沢 真琴','救急医',(194,65,12)),('大谷 圭','消防',(79,70,229)),('Astra','GPT-6.3 Astra（xhigh）',(222,251,23))]):
    x=330+i*420;d.ellipse([x-70,210,x+70,350],fill=c);T(d,x,278,n[0] if i<3 else 'AI',60,9,NAVY if i==3 else WH);T(d,x,395,n,40,7);T(d,x,445,r,27,5,SUB)
ph=[('任務と要求','要求 12'),('機体','3Dモデル・質量・強度'),('電装と飛行性能','回路図・飛行計算'),('運用','地図・手順'),('導入の提案','スライド・根拠')]
bw=330;gap=24;x0=(W-5*bw-4*gap)//2
for i,(a,b) in enumerate(ph):
    x=x0+i*(bw+gap);d.rounded_rectangle([x,560,x+bw,740],20,fill=(33,52,82),outline=ORG,width=3);T(d,x+bw//2,622,a,38,9);T(d,x+bw//2,686,b,27,5,LIME)
    if i<4:d.polygon([(x+bw+3,638),(x+bw+21,650),(x+bw+3,662)],fill=ORG)
T(d,W//2,815,'AIが作り、確かめ役のAIと検査が調べ、人が承認して、次の工程へ',34,7,SUB);sv(im,'team')
# 時間の帯
def bar(n,parts,total,ok,ttl):
    im=bg(PAPER);d=ImageDraw.Draw(im);INK=NAVY;T(d,120,110,ttl,54,9,INK,'lm');sc=1500/260;x=150;y=360
    for nm,s,c in parts:
        w=s*sc;d.rectangle([x,y,x+w-4,y+150],fill=c);tc=WH if c in(NAVY,ORG) else INK
        if w>120:T(d,x+w/2,y+58,nm,32,7,tc);T(d,x+w/2,y+106,f'{s:g}秒',32,9,tc)
        else:T(d,x+w/2,y-34,nm,28,7,INK);T(d,x+w/2,y+75,f'{s:g}',28,9,tc)
        x+=w
    lx=150+240*sc;d.line([lx,y-90,lx,y+240],fill=RED,width=6);T(d,lx,y-118,'要求 4分（240秒）',34,9,RED)
    T(d,150,640,'119番の受信から、受け取りの合図まで',40,7,(90,104,126),'lm');T(d,150,760,total,150,9,RED if not ok else (15,130,80),'lm');T(d,900,770,'約9秒 届かない' if not ok else '4分に収まった',64,9,RED if not ok else (15,130,80),'lm');sv(im,n)
G=(140,160,186)
bar('bar1',[('準備',30,ORG),('上昇',10,G),('巡航 3 km',166.7,NAVY),('降下',15,G),('引き渡し',27.2,LIME)],'249秒',False,'Astra の最初の計算')
bar('bar2',[('準備',20,ORG),('上昇',7.5,G),('巡航 3 km',166.7,NAVY),('降下',10,G),('引き渡し',27.2,LIME)],'231秒',True,'人が決め直した後の計算')
# FEM の重ね
sv(shadow_text(clear(),[(110,150,'腕の強度計算（CalculiX）',44,9,WH,L),(110,230,'最大 20.2 MPa',84,9,LIME,L),(110,345,'許せる力の 約6分の1（安全率 5.9・仮の許容 120 MPa）',32,7,WH,L),(110,400,'1本に 50 N ＋ 回転の反力。変形は60倍に誇張',28,5,WH,L)]),'o-fem')
sv(shadow_text(clear(),[(110,130,'54部品・53関節',76,9,WH,L),(110,240,'飛行・格納・引き渡しの3つの形で、干渉 0',40,7,LIME,L),(110,300,'離陸質量 6.624 kg（上限 7.5 kg）',36,7,WH,L)]),'o-studio')
sv(shadow_text(clear(),[(110,130,'12の集落のうち、10に届く',66,9,WH,L),(110,225,'2つの基地から半径 3 km。圏外の2集落も隠さない',36,7,LIME,L)]),'o-range')
