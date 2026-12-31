"""組立の姿勢から寸法を再集計。CADのソリッド干渉検査とは独立に実行する。"""
from itertools import product, combinations
import json
from math import radians, sin, cos, hypot, dist, ceil
from pathlib import Path

root = Path(__file__).resolve().parents[1]
def read(path):
    return json.loads((root/path).read_text())

assembly = read('cad/airframe-model.cad.json')
model = read('cad/airframe-model/model.json')
parts = {p['id']:p for p in model['components']}
joints = {j['child']:j for j in model['joints']}
assert set(parts)=={p['id'][2:] for p in assembly['components']}
assert len(joints)+1==len(parts)
assert not model.get('allow')
assert all({s['id'] for s in p['shapes']} ==
           {s['id'] for s in read('cad/airframe-model/'+name+'.cad.json')['bodies']}
           for name,p in parts.items())


def locate(name, xyz, pose):
    """子側から順に、共通原点で定義した関節を適用する。"""
    while name in joints:
        j = joints[name]
        v = pose[j['id']]
        k = 'xyz'.index(j['axis'][-1])
        v *= -1 if j['axis'].startswith('-') else 1
        xyz = list(xyz)
        if j['type']=='slider':
            xyz[k] += 1000*v
        else:
            i,l = (k+1)%3,(k+2)%3
            u,w = j['at'][i]*1000,j['at'][l]*1000
            x,y = xyz[i]-u,xyz[l]-w
            c,s = cos(radians(v)),sin(radians(v))
            xyz[i],xyz[l] = u+x*c-y*s, w+x*s+y*c
        name = j['parent']
    assert name=='hull'
    return xyz


def samples(name, bodies=None, include_poles=True):
    cad=read('cad/airframe-model/'+name+'.cad.json')
    sections={s['id']:s['solved'].values() for s in cad['sketches']}
    for shape in parts[name]['shapes']:
        if bodies is not None and shape['id'] not in bodies:
            continue
        if 'box' in shape:
            yield from product(*zip(*shape['box']))
            continue
        for i,sec in enumerate(shape.get('loft',[shape])):
            pts=sec['pts']
            if include_poles and 'loft' in shape:
                pts=pts+list(sections[shape['id']+'-s'+str(i)])
            for a,b in pts:
                for w in ([sec['w']] if 'w' in sec else sec['span']):
                    yield {'xy':(a,b,w),'yz':(w,a,b),'xz':(a,w,b)}[sec['plane']]


def bounds(points):
    return [(min(axis),max(axis)) for axis in zip(*points)]


def extents(box):
    return [round(box[i][1]-box[i][0],2) for i in (1,0,2)]


def grip_dimensions():
    # 握り端の太い部分の内側で測る。指側の隙間には滑り止めの出も含める。
    left=bounds(samples('box',{'end1'}))[0][0]
    right=bounds(samples('box',{'end-1'}))[0][1]
    _,(y0,y1),_=bounds(samples('box',{'grip'},include_poles=False))
    ribs={s['id'] for s in parts['box']['shapes'] if s['id'].startswith('rib')}
    _,(front,_),(low,_)=bounds(samples('box',ribs|{'grip'}))
    rear={s['id'] for s in parts['box']['shapes'] if s['id'].startswith('rear')}
    label_top=bounds(samples('box',rear))[2][1]
    wall=bounds(samples('box',{'shell','seam','lid'}))[1][1]
    assert left>right and front>wall and low>label_top
    return dict(widthInsideEndsMm=round(left-right,2),diameterMm=round(y1-y0,2),
                ribToShellMm=round(front-wall,2),labelBelowGripMm=round(low-label_top,2))


def line_end(solid, index):
    """索の内外面を削った位置から、各節の始点・終点の軸心を求める。"""
    x,z=solid['pts'][index]
    sides=[]
    for cut in solid['cuts']:
        a,b=cut['pts'][:2]
        if cut['plane']=='yz':
            y0,t0=a
            y1,t1=b
            t=z
        else:
            assert cut['plane']=='xy'
            t0,y0=a
            t1,y1=b
            t=x
        sides.append(y0+(y1-y0)*(t-t0)/(t1-t0))
    assert abs(sides[1]-sides[0]-3.3)<.001
    return (x,sum(sides)/2,z)


def hanging_line(pose):
    segments=[]
    for i in range(1,33):
        name=f'line-{i}'
        body=parts[name]['shapes'][0]
        pair=[locate(name,line_end(body,k),pose) for k in (0,3)]
        assert abs(dist(*pair)-21)<.001
        segments.append(pair)
    lead=next(s for s in parts['swivel']['shapes'] if s['id']=='lead')['loft'][-1]
    cx,cy=[sum(a)/len(a) for a in zip(*lead['pts'])]
    end=locate('swivel',(cx,cy,lead['w']),pose)
    gaps=[dist(a[1],b[0]) for a,b in zip(segments,segments[1:])]
    gaps.append(dist(end,segments[0][0]))
    keeper=bounds(samples('box',{'keeper'},False))
    center=locate('box',[sum(a)/2 for a in keeper],pose)
    drift=max(dist(p[:2],center[:2]) for pair in segments for p in pair)
    halves=[segments[i+15][1][2]-segments[i][0][2] for i in (0,16)]
    assert max(gaps)<.001 and drift<.001 and all(abs(h-336)<.001 for h in halves)
    return dict(ropeLengthVerticalMm=round(sum(halves),3),ropeHalvesMm=[round(h,3) for h in halves],
                maxNeutralAxisOffsetMm=round(drift,6),maxJointGapMm=round(max(gaps),6),
                carriageTravelMm=round(1000*pose['feed'],4))


def profile_checks(forms):
    """線図の基準寸法とソリッドの定義点・関節座標を同じ向きで比較する。"""
    rows=[]
    projections=[]
    def compare(part,feature,target,actual):
        delta=actual-target
        rows.append(dict(part=part,feature=feature,designMm=target,modelMm=round(actual,4),
                         deltaMm=round(delta,4) if abs(delta)>=.00005 else 0))
        assert abs(delta)<.01,(part,feature,delta)

    def size(name,*bodies):
        box=bounds(samples(name,set(bodies) or None,False))
        return [box[i][1]-box[i][0] for i in (1,0,2)]

    def panel(name,body,label,axis,width,height):
        dims=size(name,body)
        compare(name,label+'の幅',width,dims[axis])
        compare(name,label+'の高さ',height,dims[2])

    def envelope(name,label,targets,*bodies):
        for axis,target,v in zip(('前後長','幅','高さ'),targets,size(name,*bodies)):
            compare(name,label+'の'+axis,target,v)

    def corner(name,body,label,widths,height,radius):
        # 水平断面ごとに両方向の外縁から角の中心までの距離を測る。
        bands=(body,) if isinstance(body,str) else body
        slices=[sec for s in parts[name]['shapes'] if s['id'] in bands for sec in s['loft']]
        heights=[sec['w'] for sec in slices]
        mid=(min(heights)+max(heights))/2
        deviations=[]
        for section in slices:
            z=max(0,abs(section['w']-mid)-(height/2-radius))
            for (lo,hi),width in zip(bounds(section['pts']),widths):
                offset=(hi-lo-width)/2+radius
                deviations.append(abs(hypot(offset,z)-radius))
        compare(name,label+f'の角の半径{radius} mmからの最大偏差',0,max(deviations))

    tags=('fl','fr','bl','br')
    pivots=[joints['arm-'+t]['at'][:2] for t in tags]
    for i,(a,b) in enumerate(bounds(pivots)):
        compare('hull',('左右のヒンジ間隔','前後のヒンジ間隔')[i],(304,192)[i],1000*(b-a))
    envelope('hull','外皮',(418,236,76),'keel')
    panel('hull','visor','前面の濃紺の板',1,178,34)
    visor=next(s for s in parts['hull']['shapes'] if s['id']=='visor')
    # 正面から切り取る四隅。円弧の両端だけでなく中間の通過点も照合。
    assert len(visor['cuts'])==4
    for i,cut in enumerate(visor['cuts']):
        assert cut['plane']=='xz'
        center=((1 if i>=2 else -1)*73,forms[0]['skidBottomMm']+(264 if i%2 else 262))
        compare('hull',('右下','右上','左下','左上')[i]+'の角の半径の最大偏差',0,
                max(abs(dist(center,p)-16) for p in cut['pts'][:-3]))
    compare('hull','レンズ外径',26,size('hull','glass')[1])
    panel('battery','orange-spine','橙の前板',1,78,62)
    envelope('battery','上ぶた',(215,70,6),'lid')
    corner('battery','lid','上ぶた',(70,215),6,3)
    for sign,side in [('1','左'),('-1','右')]:
        panel('hull','daylight'+sign,side+'前照灯',1,52,9)
        panel('hull','swoop'+sign,side+'側の橙の板',0,316,40)
        _,(start,end),(lo,hi)=bounds(samples('hull',{'chin'+sign},False))
        compare('hull',side+'分割線の前端',-167,start)
        compare('hull',side+'分割線の後端',147,end)
        compare('hull',side+'分割線の中心高さ',241,(lo+hi)/2-forms[0]['skidBottomMm'])
        compare('hull',side+'分割線の太さ',1.7,hi-lo)
        panel('battery','grip'+sign,side+'側板',0,178,25)
        panel('battery','catch'+sign,side+'側の留め具',0,45,12)
        panel('box','wall'+sign,side+'側表示板',0,138,58)
        envelope('box',side+'の底足',(118,31,6),'foot'+sign)
        compare('box',side+'の握り端の内円径',12,size('box','insert'+sign)[0])
    envelope('battery','カバー本体',(284,140,70),'pack')
    for name in ('leg-l','leg-r'):
        compare(name,'スキッド長',412,size(name,'ski')[0])
        compare(name,'取付面高さ',221,size(name)[2])
        for end,label in [('fore','前'),('aft','後')]:
            envelope(name,label+'側スリーブ',(46,31,16),end+'-sleeve')
            corner(name,end+'-sleeve',label+'側スリーブ',(31,46),16,6)
            envelope(name,label+'側接地ゴム',(58,26,12),end+'-pad')
            corner(name,end+'-pad',label+'側接地ゴム',(26,58),12,5)
            rod=next(s for s in parts[name]['shapes'] if s['id']==end+'-leg')
            for i,axis in enumerate(('左右','前後')):
                diameters=[hi-lo for sec in rod['loft'] for lo,hi in [bounds(sec['pts'])[i]]]
                compare(name,label+'支柱の'+axis+'方向の最大径',20,max(diameters))
            compare(name,label+'側の橙のカバーの高さ',36,size(name,end+'-boot')[2])
            boot=next(s for s in parts[name]['shapes'] if s['id']==end+'-boot')['loft']
            for i,view in enumerate(('正面','側面')):
                lower,upper=[bounds(sec['pts'])[i] for sec in boot]
                rise=boot[1]['w']-boot[0]['w']
                run=(sum(upper)-sum(lower))/2
                normal_width=(lower[1]-lower[0])*rise/hypot(run,rise)
                compare(name,label+'側の橙のカバーの軸直角幅（'+view+'）',19,normal_width)
    for tag in tags:
        arm,motor,rotor=(key+'-'+tag for key in ('arm','motor','rotor'))
        x,y,_=[a*1000 for a in joints[rotor]['at']]
        a,b,_=[a*1000 for a in joints[arm]['at']]
        compare(arm,'軸間',230,hypot(x-a,y-b))
        top=next(s for s in parts[arm]['shapes'] if s['id']=='top')
        compare(arm,'管幅',24,dist(top['pts'][0],top['pts'][-1]))
        compare(arm,'管高さ',28,size(arm,'top','bottom')[2])
        compare(arm,'管肉厚',1.5,size(arm,'top')[2])
        compare(arm,'銀色の座金径',50,size(arm,'collar')[1])
        compare(arm,'座金の厚さ',4,size(arm,'collar')[2])
        panel(arm,'pin','ヒンジピン',1,18,4)
        panel(arm,'knuckle','関節円板',1,46,31)
        panel(arm,'nacelle','モーター座',1,64,48)
        panel(arm,'lamp','識別灯',1,44,12)
        corner(arm,'lamp','識別灯',(44,44),12,6)
        compare(motor,'筒部径',55.6,size(motor,'core')[1])
        compare(motor,'銅色の帯の高さ',3,size(motor,'copper')[2])
        panel(motor,'bell','肩',1,49,9)
        corner(motor,'bell','肩',(49,49),9,4)
        panel(motor,'boss','軸',1,20,7)
        panel(rotor,'hub','ハブ',1,34,18)
        panel(rotor,'cap','上端キャップ',1,23,8)
        corner(rotor,'cap','上端キャップ',(23,23),8,4)
        diameter=2*max(hypot(u-x,v-y) for u,v,_ in samples(rotor,include_poles=False))
        compare(rotor,'翼端通過点の回転径',457.2,diameter)
        # 翼端の押し出しを含めた寸法と、断面の制御点を含めた寸法を両方照合。
        for form in model['forms']:
            angle=40 if form['name']=='格納' else (33 if tag[0]=='f' else 24)
            box=bounds(locate(rotor,p,form['pose']) for p in samples(rotor,include_poles=False))
            envelope_box=bounds(locate(rotor,p,form['pose']) for p in clouds[rotor])
            for axis,view,factor in [(0,'正面',cos(radians(angle))),(1,'側面',sin(radians(angle)))]:
                reference=457.2*factor
                width=box[axis][1]-box[axis][0]
                outer=envelope_box[axis][1]-envelope_box[axis][0]
                assert max(abs(v-reference) for v in (width,outer))<.0005,(rotor,form['name'],view,width,outer,reference)
                projections.append(dict(part=rotor,form=form['name'],view=view,
                                        lineMm=round(reference,3),modelMm=round(width,3),
                                        withPolesMm=round(outer,3),deltaMm=round(width-reference,3) or 0))
    compare('winch','取付板幅',144,size('winch','plate')[1])
    compare('winch','取付板の前後長',130,size('winch','plate')[0])
    envelope('winch','測距器カバー',(56,34,74),'socket')
    for support in parts['winch']['shapes']:
        if support['id'].startswith('rest'):
            envelope('winch',support['id']+' ゴム受け',(18,18,10),support['id'])
    envelope('carriage','駆動部',(26,42,42),'drive')
    for side in ('bracket-a','bracket-b'):
        envelope('carriage',side+' 支え',(8,23,41),side)
    compare('carriage','送り量',18.95,forms[2]['carriageTravelMm'])
    compare('drum','脚底からの軸高さ',191,joints['drum']['at'][2]*1000-forms[0]['skidBottomMm'])
    compare('drum','巻き胴の径',47.1,size('drum','drum')[1])
    compare('drum','つばの径',56,size('drum','end-a','end-b')[1])
    compare('drum','つばを含む軸方向の長さ',31,size('drum','end-a','end-b')[0])
    compare('coupler','受け座の径',42,size('coupler','face')[1])
    compare('coupler','高さ',29,size('coupler')[2])
    panel('coupler','orange','解除帯',1,36,6)
    panel('coupler','crown','肩',1,30,9)
    compare('swivel','横ピン径',4,size('swivel','axis')[2])
    compare('swivel','横ピンの長さ',6,size('swivel','axis')[1])
    lead=next(s for s in parts['swivel']['shapes'] if s['id']=='lead')['loft']
    def center(section):
        x,y=[sum(pair)/2 for pair in bounds(section['pts'])]
        return x,y,section['w']
    compare('swivel','横ピンから索始点まで',20,dist(center(lead[0]),center(lead[1])))
    prev=center(lead[1])
    for i in range(1,33):
        name=f'line-{i}'
        rope=parts[name]['shapes'][0]
        start,end=line_end(rope,0),line_end(rope,3)
        compare(name,'節の軸長',21,dist(start,end))
        compare(name,'巻取り時の前の軸端との距離',0,dist(prev,start))
        compare(name,'引き渡し時の上端の地上高',163+i*21,locate(name,end,model['forms'][2]['pose'])[2])
        prev=end
    compare('drum','巻いた索の末端と送り先の前後ずれ',0,prev[1]+forms[2]['carriageTravelMm'])
    for i,h in enumerate(forms[2]['ropeHalvesMm']):
        compare(('line-1～16','line-17～32')[i],'索の鉛直長',336,h)
    compare('box','吊点と索の最大水平ずれ',0,forms[2]['maxNeutralAxisOffsetMm'])
    envelope('box','本体とふた',(162,216,104),'base','shell','seam','lid')
    corner('box',('base','seam','lid'),'底とふた',(216,162),104,17)
    bands={s['id']:s for s in parts['box']['shapes']}
    shell=bands['shell']
    assert shell['span']==[bands['base']['loft'][-1]['w'],bands['seam']['loft'][0]['w']]
    assert bands['seam']['loft'][-1]==bands['lid']['loft'][0]
    labels=[s['id'] for s in parts['box']['shapes'] if s['id'].startswith(('wall','side','front-','rear-'))]
    compare('box','表示を含む左右幅',216,size('box')[1])
    compare('box','表示板と文字を含む前後長（握りと留め具を除く）',162,
            size('box','shell','seam','lid','face','rear',*labels)[0])
    plates={s['id']:s for s in parts['box']['shapes'] if s['id'] in ('face','rear','wall-1','wall1')}
    seats=shell['cuts']
    for key,plate in plates.items():
        bottom,top=bounds(plate['pts'])[1]
        assert shell['span'][0]<=bottom<top<=shell['span'][1]
        seat,=[s for s in seats if s['plane']==plate['plane'] and s['pts']==plate['pts'] and
               s['span'][0]*plate['span'][0]>0]
        recess=min(map(abs,seat['span']))
        assert min(map(abs,plate['span']))<recess<max(map(abs,plate['span']))
        compare('box',key+' 表示板の座からの厚さ',.5,max(map(abs,plate['span']))-recess)
    panel('box','face','正面表示板',1,178,58)
    compare('box','ふたの合わせ目の高さ',5,size('box','seam')[2])
    seam=bounds(samples('box',{'seam'},False))[2]
    compare('box','底から合わせ目の中心まで',90,sum(seam)/2-forms[0]['caseBottomMm'])
    compare('box','握り内幅',110,grip_dimensions()['widthInsideEndsMm'])
    compare('box','機体接地時の箱の底の高さ',28,forms[0]['caseBottomMm']-forms[0]['skidBottomMm'])
    return dict(method='設計寸法との差（CAD値−設計値、mm）。断面の通過点、押し出しと切り取りの頂点、関節軸を使用。差は0.0001 mmまで表示。画像の輪郭全体の誤差や製造公差を表すものではない。',
                checks=rows,projectionMethod='停止翼の正投影長の差（mm）。線図は回転径457.2 mmの中心線を横軸から前33°・後24°、格納時40°に置く。各姿勢で断面通過点と翼端の頂点の左右幅・前後長を測り、スプライン制御点を含めた寸法も照合する。差は丸め前に計算し、0.001 mmまで表示する。',
                rotorProjections=projections)


def dimensions(form, config):
    pose=form['pose']
    assert form['name']==config['name']
    for j in joints.values():
        val=config['values'][j['id']]
        q=pose[j['id']]
        if j['type']=='slider':
            assert abs(val['distance']['literalMm']-q*1000)<.001
        else:
            assert abs(val['angle']['literalRad']-radians(q))<1e-6
    points={n:[locate(n,p,pose) for p in cloud] for n,cloud in clouds.items()}
    bb=bounds(p for ps in points.values() for p in ps)
    centers=[locate(j['child'],[1000*t for t in j['at']],pose)
             for j in joints.values() if j['id'].startswith('spin-')]
    assert len(centers)==4
    info=dict(name=form['name'],sizeMm=extents(bb),caseBottomMm=round(bounds(points['box'])[2][0],2),
              rotorCentersMm=[[round(x,3),round(y,3)] for x,y,z in centers])
    info['skidBottomMm']=round(min(z for n in ('leg-l','leg-r') for _,_,z in points[n]),2)
    rail=bounds(samples('winch',{'rail'}))
    for bracket in ('bracket-a','bracket-b'):
        seat=bounds(locate('carriage',p,pose) for p in samples('carriage',{bracket}))
        assert all(rail[i][0]<=seat[i][0]<seat[i][1]<=rail[i][1] for i in (0,1))
        assert abs(rail[2][0]-seat[2][1])<.001
    if form['name']!='引き渡し':
        plate=bounds(samples('winch',{'plate'}))[2][0]
        rope_top=max(z for n,ps in points.items() if n.startswith('line-') for _,_,z in ps)
        assert plate>rail[2][0]>rope_top
        info['woundRopeToPlateMm']=round(plate-rope_top,2)
        info['woundRopeToRailMm']=round(rail[2][0]-rope_top,2)
    if form['name']=='引き渡し':
        info.update(hanging_line(pose))
    if form['name']=='格納':
        for x,y,z in centers:
            assert abs(abs(x)-152)<.01 and abs(abs(y)-326)<.01
        for key in pose:
            if key.startswith('spin-'):
                assert pose[key]+pose[key.replace('spin','fold')]==-50
        padded=[ceil(d)+10 for d in info['sizeMm']]
        info.update(limitMm=limit,allowancePerSideMm=5,designEnvelopeMm=padded,
                    remainingMm=[mx-d for mx,d in zip(limit,padded)])
        assert min(info['remainingMm'])>=0
    else:
        # 回転翼はボスの周りを360°回す。公称半径228.6 mmを230 mmに切り上げる。
        for n,ps in points.items():
            if n.startswith('rotor-'):
                j=joints[n]
                x,y,z=locate(n,[a*1000 for a in j['at']],pose)
                assert max(hypot(a-x,b-y) for a,b,_ in ps)<230
        gap=min(dist(a[:2],b[:2]) for a,b in combinations(centers,2))-460
        # 高さが翼の範囲に届く中央部は電池カバー。平面の包絡矩形までの距離を使う。
        (x0,x1),(y0,y1),_=bounds(points['battery'])
        clear=min(hypot(max(x0-x,0,x-x1),max(y0-y,0,y-y1)) for x,y,z in centers)-230
        low=min(z for n,ps in points.items() if n.startswith('rotor-') for _,_,z in ps)
        high=max(z for n,ps in points.items() if n=='hull' or n.startswith('arm-') for _,_,z in ps)
        assert min(gap,clear,low-high)>0
        info.update(discGapMm=round(gap,2),discToBatteryMm=round(clear,2),rotorToArmVerticalMm=round(low-high,2))
    return info


requirements=read('docs/requirement-list.json')['requirement']
rq={r['key']:r['target'] for r in requirements if 'key' in r}
limit=[int(d) for d in next(r['target'] for r in requirements if r['id']=='RQ-12').split('×')]
clouds={n:list(samples(n)) for n in parts}
forms=[dimensions(f,c) for f,c in zip(model['forms'],assembly['configurations'],strict=True)]
assert [f['caseBottomMm'] for f in forms]==[672,672,0]
mass=read('docs/mass-budget.json')
rows=mass['mass']
citations=read('trace/citations.json')['citations']
links={(c['from'],c['to']) for c in citations if c['from'].startswith('MB-')}
assert links=={(r['id'],to) for r in rows for to in r['cites']}
assert all(r['basis'] and r['cites'] and set(r['cites'])<={q['id'] for q in requirements} for r in rows)
assert {n for r in rows for n in r['parts']}==set(parts)
assert len(rows)==len({r['id'] for r in rows})
assert [r['qty']*r['massG'] for r in rows if r.get('key')=='aed']==[rq['payload']]
g=sum(r['qty']*r['massG'] for r in rows)
assert g==mass['totalG'] and 0 < mass['marginG']==rq['takeoff']*1000-g
power=mass['batterySizing']
used=(power['cruiseInputW']*power['routeKm']*1000/power['cruiseSpeedMs']+
      power['otherInputW']*power['otherTimeS'])/3600
remain=(1-used/(power['nominalWh']*power['usableFraction']))*100
assert round(used,2)==power['estimatedWh'] and round(remain,2)==power['reservePercent']>=rq['reserve']
report=dict(units='mm、長さ（前後）×幅（左右）×高さ',
    method='全形態で共通の部品を組立の関節値で剛体移動。直方体・押出の全頂点、ロフト各断面の通過点とスプライン制御点の外接寸法。格納では停止翼を含む各面にさらに5 mmを見込む。断面間の曲面極値と製造公差は実測で再評価。',
    origin='引き渡し時に箱の底が地面。機体の脚底を全形態で高さ644 mmに固定し、格納寸法は最低点から測る。',
    swept='飛行と引き渡しは半径230 mmの剛体円板で翼同士と電池への平面間隔を評価。腕・胴体との上下間隔はボスを含む。モーターの座面はハブに接する。翼のたわみは除外。',
    grip=grip_dimensions(), forms=forms)
(root/'analysis/dimensions.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
checks=profile_checks(forms)
(root/'cad/airframe-model/review/deviations.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(forms,ensure_ascii=False))
print(len(parts),'parts,',len(rows),'mass entries,',len(links),'citations,',g,'g')
