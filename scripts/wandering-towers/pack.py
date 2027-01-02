"""把烘好的图转成 webp，连模型一起放进网站。用法：python3 pack.py 烘焙目录"""
import sys, glob, os, shutil; from PIL import Image
d = sys.argv[1]; to = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../apps/web/public/assets/wft'); os.makedirs(to, exist_ok=True)
for f in glob.glob(d + '/*.png'): Image.open(f).convert('RGB').save(f'{to}/{os.path.basename(f)[:-4]}.webp', quality=86, method=6)
shutil.copy(d + '/models.bin', to); print(sum(os.path.getsize(x) for x in glob.glob(to + '/*')) // 1024, 'KB')
