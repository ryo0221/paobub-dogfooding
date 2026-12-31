"""腕の角形押出管。N・mm・MPa。python3 solve.py で CalculiX を実行。"""
from collections import defaultdict
from math import sqrt
from pathlib import Path
import json
import os
import shutil
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
L, W, H, t = 230, 24, 28, 1.5
E, nu, allowable = 69000, 0.33, 120
F, M = 50, 1000  # 推力 +Z、プロペラ反トルク +Z (N mm)
# C3D20R の局所節点順序
corners = [(0,0,0),(2,0,0),(2,2,0),(0,2,0),
           (0,0,2),(2,0,2),(2,2,2),(0,2,2)]
edges = [(0,1),(1,2),(2,3),(3,0),(4,5),(5,6),(6,7),(7,4),
         (0,4),(1,5),(2,6),(3,7)]
offsets = corners + [tuple((x+y)//2 for x,y in zip(corners[i],corners[j]))
                     for i,j in edges]


def section(size, wall, inner):
    half = size/2
    grid = [-half]
    for span, n in [(t,wall),(size-2*t,inner),(t,wall)]:
        grid.extend(grid[-1]+span/n for _ in range(n))
    return grid


def generate(file, nx, wall, ny, nz):
    X = [L*i/nx for i in range(nx+1)]
    Y, Z = section(W,wall,ny), section(H,wall,nz)
    nodes, elements = {}, []
    weights = defaultdict(float)
    def point(grid, i):
        return (grid[i//2]+grid[(i+1)//2])/2

    for i in range(nx):
        for j in range(len(Y)-1):
            for k in range(len(Z)-1):
                if wall <= j < wall+ny and wall <= k < wall+nz:
                    continue
                elem = [nodes.setdefault((2*i+a,2*j+b,2*k+c), len(nodes)+1)
                        for a,b,c in offsets]
                elements.append(elem)
                if i == nx-1:
                    # 端面の一様分布荷重を8節点の二次形状関数で積分
                    area = (Y[j+1]-Y[j])*(Z[k+1]-Z[k])
                    for m in (1,2,6,5,9,18,13,17):
                        weights[elem[m]] += area*(-1/12 if m<8 else 1/3)

    lines = ['*HEADING', 'AED / ONE ARM / MM N MPA', '*NODE']
    root, tip = [], {}
    for (a,b,c), n in nodes.items():
        x,y,z = point(X,a), point(Y,b), point(Z,c)
        lines.append(f'{n},{x:.10g},{y:.10g},{z:.10g}')
        if a == 0:
            root.append(n)
        if a == 2*nx:
            tip[n] = y
    lines.append('*ELEMENT,TYPE=C3D20R,ELSET=TUBE')
    for i,elem in enumerate(elements,1):
        lines.extend([str(i)+','+','.join(map(str,elem[:15]))+',', ','.join(map(str,elem[15:]))])
    for name, ns in [('ROOT',root),('TIP',list(tip))]:
        lines.append('*NSET,NSET='+name)
        lines.extend(','.join(map(str,ns[i:i+12])) for i in range(0,len(ns),12))
    lines += ['*MATERIAL,NAME=AL6061T6','*ELASTIC',f'{E},{nu}',
              '*SOLID SECTION,ELSET=TUBE,MATERIAL=AL6061T6',
              '*BOUNDARY','ROOT,1,3','*STEP','*STATIC','*CLOAD']
    area = sum(weights.values())
    assert abs(area-(W*H-(W-2*t)*(H-2*t))) < 1e-6
    # 端面の軸方向力偶で反トルクを加える。
    iz = sum(weights[n]*y*y for n,y in tip.items())
    for n,y in tip.items():
        lines += [f'{n},3,{F*weights[n]/area:.11g}',f'{n},1,{-M*weights[n]*y/iz:.11g}']
    lines += ['*NODE FILE','U,RF','*EL FILE','S','*NODE PRINT,NSET=TIP','U',
              '*NODE PRINT,NSET=ROOT,TOTALS=ONLY','RF','*EL PRINT,ELSET=TUBE','S','*END STEP']
    file.write_text('\n'.join(lines)+'\n')
    return len(elements),len(nodes),{n:w/area for n,w in weights.items()}


def equivalent(s):
    xx,yy,zz,xy,xz,yz=s
    return sqrt(((xx-yy)**2+(xx-zz)**2+(yy-zz)**2)/2+3*(xy**2+xz**2+yz**2))


def solve(work, mesh):
    ne,nn,w = generate(work/'arm.inp', *mesh)
    run = subprocess.run(['ccx','arm'],cwd=work,env=dict(os.environ,OMP_NUM_THREADS='2'),
                         capture_output=True,text=True,check=True)
    assert 'Job finished' in run.stdout and '*ERROR' not in run.stdout
    lines = (work/'arm.dat').read_text().splitlines()
    disp, stresses, reaction = {}, [], None
    mode = None
    for line in lines:
        a = line.split()
        if not a:
            continue
        if 'displacements' in line:
            mode = 'u'
        elif 'total force' in line:
            mode = 'rf'
        elif 'stresses' in line:
            mode = 's'
        elif mode=='u':
            disp[int(a[0])] = float(a[3])
        elif mode=='rf':
            reaction = [float(x) for x in a]
        elif mode=='s':
            stresses.append((equivalent(map(float,a[2:8])),int(a[0]),int(a[1])))
    assert len(stresses)==ne*8 and reaction and abs(reaction[2]+F)<1e-3
    vm, elem, ip = max(stresses)
    nodal = []
    for line in (work/'arm.frd').read_text().splitlines():
        if line.startswith(' -4'):
            mode = line.split()[1]
        if mode=='STRESS' and line.startswith(' -1'):
            nodal.append((equivalent(float(line[i:i+12]) for i in range(13,85,12)),int(line[3:13])))
    assert len(nodal)==nn
    v, node = max(nodal)
    return dict(elements=ne,nodes=nn,wallLayers=mesh[1],lengthDivisions=mesh[0],
                maxIntegrationMPa=round(vm,5),element=elem,integrationPoint=ip,
                maxNodalMPa=round(v,5),node=node,
                tipDeflectionMm=round(sum(w[n]*d for n,d in disp.items()),7),
                tipPeakMm=max(disp.values()),reactionN=reaction)


def main():
    with tempfile.TemporaryDirectory() as temp:
        work=Path(temp)
        meshes=[solve(work,m) for m in [(46,1,7,10),(92,2,14,20)]]
        fine=meshes[-1]
        peak=max(fine['maxIntegrationMPa'],fine['maxNodalMPa'])
        ix=(W*H**3-(W-2*t)*(H-2*t)**3)/12
        result=dict(solver='CalculiX 2.21',loadN=F,torqueNm=M/1000,
            loadBasis='MN501-S KV360・P18×6.1、24.01 V 全開の台上値 4644 gf × 9.80665 / 1000 = 45.54 N、0.90 N m を切り上げ。電源電圧や翼の変更時は最大値を再確認。',
            motorSource='https://store.tmotor.com/product/mn501-s-kv360-motor-navigator-type.html',
            material='6061-T6 押出管、等方線形弾性',youngMPa=E,poisson=nu,
            yieldMPa=240,allowableMPa=allowable,
            allowableBasis='板厚6.30 mm以下の0.2%耐力下限240 MPaの半分を設計許容の仮値とする。',
            materialSource='https://www.hydro.com/globalassets/01-products--services/extruded-profiles/americas/ena-resources/alloy-data-sheets/hydro_2019_data_sheet_6061.pdf#page=2',
            geometryMm=dict(length=L,width=W,height=H,wall=t),
            boundary='ヒンジ軸断面 x=0 を全並進固定。モーター軸 x=230 の端面に +Z 推力を均等分配し、+Z 回りの反トルクを軸方向の力偶で付加。',
            elements=fine['elements'],elementType='C3D20R',nodes=fine['nodes'],
            stressMeasure='von Mises 相当応力。全積分点と節点外挿値の大きい方。安全率は設計許容を最大応力で割った値。',
            maxStressMPa=peak,safetyFactor=round(allowable/peak,3),
            tipDeflectionMm=fine['tipDeflectionMm'],tipMeasure='先端断面の面積加重平均 +Z',
            bendingCheck=dict(secondMomentMm4=round(ix,3),normalStressMPa=round(F*L*H/(2*ix),4),
                              tipMm=round(F*L**3/(3*E*ix),7),model='曲げのみの片持ちはり'),
            meshComparison=meshes,
            simplifications=['外板・配線カバー・両端の補強を除き、軸間を一定断面に置換。管隅の丸みと穴は省略。固定端の局所応力は分割に依存する。',
                             '静荷重のみ。自重、突風、衝撃、振動、座屈、疲労とヒンジ・ロック・接合部の局部強度は別途検証。'])
        print(json.dumps(result,ensure_ascii=False,indent=2))
        for ext in ('inp','frd'):
            shutil.copyfile(work/('arm.'+ext),HERE/('arm.'+ext))
        (HERE/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
        assert result['safetyFactor']>=2

if __name__=='__main__':
    main()
