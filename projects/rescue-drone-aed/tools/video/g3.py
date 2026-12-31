exec(open('/root/v/e/g1.py').read().split('# 題')[0])
im=clear();d=ImageDraw.Draw(im);d.rounded_rectangle([640,640,1500,850],26,fill=(20,35,57,235));T(d,820,745,'48',150,9,LIME);T(d,1215,712,'項目が「要確認」に',46,9);T(d,1215,780,'機体8・飛行19・運用15・提案6',32,7,SUB);sv(im,'o-48')
S=[('0秒','119番を受信','指令員'),('〜20秒','経路を選び、離陸を承認','指令員・運航者'),('〜3分','30 mの高さを巡航','学校の上は飛ばない'),('204秒','着いて静止','人との距離 10 m以上'),('〜218秒','ロープでAEDを降ろす','接地を確かめて外す'),('231秒','受け取りの合図','近づくのは合図の後')]
im=bg(PAPER);d=ImageDraw.Draw(im);T(d,120,110,'16の手順と、中止の条件',54,9,NAVY,'lm')
for i,(t,a,b) in enumerate(S):
    x=110+(i%3)*580;y=190+(i//3)*230;d.rounded_rectangle([x,y,x+550,y+200],20,fill=WH,outline=(205,216,230),width=3);d.rounded_rectangle([x+24,y+22,x+200,y+76],27,fill=ORG if i in(0,5) else NAVY);T(d,x+112,y+48,t,30,9);T(d,x+28,y+118,a,36,9,NAVY,'lm');T(d,x+28,y+166,b,27,5,(90,104,126),'lm')
d.rounded_rectangle([110,670,1820,880],20,fill=(255,238,236),outline=RED,width=3);T(d,150,722,'こうなったら、飛ばさない・降ろさない',38,9,RED,'lm')
T(d,150,784,'風が 5 m/s を超えた ・ 雨 ・ 人が近づいた ・ 通信や位置が途切れた ・ 電池が足りない',34,7,NAVY,'lm')
T(d,150,840,'4分に間に合わない見込みなら、飛ぶ前に指令員へ伝える',34,7,NAVY,'lm');sv(im,'steps')
im=bg();d=ImageDraw.Draw(im);d.ellipse([130,150,270,290],fill=LIME);T(d,200,218,'AI',60,9,NAVY);T(d,310,195,'Astra の報告',46,9,WH,'lm');T(d,310,250,'PaoBub の「電装と飛行性能」に返ってきた答えから',28,5,SUB,'lm')
d.rounded_rectangle([130,340,1790,800],30,fill=(33,52,82))
for i,(t,c) in enumerate([('無風で3 km先への到着は約222秒ですが、',WH),('受け取りの合図まで約249秒かかり、',WH),('4分の要求を約9秒超えます。',LIME)]):T(d,200,430+i*130,t,68,9,c,'lm')
sv(im,'quote')
im=clear();d=ImageDraw.Draw(im);d.rounded_rectangle([640,640,1500,850],26,fill=(20,35,57,235));T(d,790,745,'0',150,9,LIME);T(d,1180,712,'「要確認」は、ゼロに',46,9);T(d,1180,780,'48 → 40 → 21 → 6 → 0',36,7,SUB);sv(im,'o-0')
