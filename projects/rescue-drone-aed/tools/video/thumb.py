exec(open('/root/v/e/g1.py').read().split('# 題')[0])
import subprocess
subprocess.run(['ffmpeg','-v','error','-y','-ss',sys.argv[1],'-i','/root/v/src/'+sys.argv[2],'-frames:v','1','-vf','crop=1000:563:90:190','/tmp/t.png'])
im=Image.open('/tmp/t.png').convert('RGBA').resize((W,H));g=Image.new('RGBA',(W,H),(8,16,32,70));im.alpha_composite(g)
shadow_text(im,[(90,120,'119番から、',104,9,WH,'la'),(90,250,'AEDが空を',150,9,LIME,'la'),(90,430,'飛んでくる',150,9,LIME,'la')])
d=ImageDraw.Draw(im);d.rounded_rectangle([90,900,1000,1000],20,fill=ORG);T(d,545,948,'PaoBub × GPT-6.3 Astra',56,9)
im.convert('RGB').save('/root/v/e/thumbnail.png')
