import re
src=open('/root/v/e/g1.py').read()
exec(src.split('# 題')[0])
# 人だけ
im=Image.open(O+'team.png').convert('RGB');a=im.copy();d=ImageDraw.Draw(a);d.rectangle([0,500,W,H],fill=NAVY);T(d,W//2,700,'人は、目的を伝え、決めて、承認する',50,9,WH);T(d,W//2,785,'AIは、設計・計算・地図・提案書を作る',50,9,LIME);sv(a,'team1')
a=bg();d=ImageDraw.Draw(a);T(d,W//2,360,'そらAED開発室',110,9);T(d,W//2,500,'PaoBub の Project「空飛ぶAED」',52,7,LIME);T(d,W//2,640,'3Dモデル ・ 回路図 ・ 計算 ・ 地図 ・ スライド',44,7,SUB);T(d,W//2,715,'ぜんぶ、ひとつの場所でつながる',44,7,SUB);sv(a,'proj')
# 電流
im=bg(PAPER);d=ImageDraw.Draw(im);T(d,120,110,'巡航に必要な、電池の電流',54,9,NAVY,'lm');base=800;sc=8.2
for i,(n,v,c,s) in enumerate([('はじめの機体','67.2',NAVY,'AED 1.1 kg・6.6 kg'),('重いAED','77.9',RED,'AED 1.8 kg・7.3 kg'),('設計目標','67.5',(15,130,80),'巡航の電力 13% 減・試作で確かめる')]):
    x=230+i*530;h=float(v)*sc;d.rounded_rectangle([x,base-h,x+300,base],14,fill=c);T(d,x+150,base-h+160,v+' A',64,9);T(d,x+150,base+48,n,38,9,NAVY);T(d,x+150,base+96,s,26,5,(90,104,126))
y=base-70*sc;d.line([150,y,1770,y],fill=ORG,width=6);T(d,1770,y-36,'上限 70 A',36,9,ORG,'rm');sv(im,'amp')
sv(shadow_text(clear(),[(W//2,470,'人が決めて、AIが作り、',88,9,WH,'mm'),(W//2,590,'PaoBubがつなぐ。',88,9,LIME,'mm')]),'o-pay')
im=bg();d=ImageDraw.Draw(im);T(d,W//2,190,'119番から、AEDが空を飛んでくる',72,9);T(d,W//2,280,'PaoBub × GPT-6.3 Astra（xhigh）',38,7,LIME)
for i,t in enumerate(['会社・町・人物は架空です。実在のAEDやドローンの製品ではありません','成果物は、GPT-6.3 Astra が PaoBub で実際に作りました（待ち時間は早回し・編集）','性能はすべて計算上の値で、実機では飛ばしていません','町を飛ぶ映像は、Astra の機体と地図から描いた再現です。家・木・丘の起伏は演出です','救急車の時間：総務省消防庁「救急・救助の現況」令和8年版　　生存率：同「消防白書」令和7年版']):
    y=430+i*78;d.ellipse([222,y-7,236,y+7],fill=ORG);T(d,262,y,t,33,5,WH,'lm')
sv(im,'end')
