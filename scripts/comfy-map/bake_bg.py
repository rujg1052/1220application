"""python bake_bg.py <배경 원화 폴더> : 배경 그림 → 도트(폭 360칸, 128색) → 2배로 저장"""
import sys,glob,os; from concurrent.futures import ThreadPoolExecutor; from PIL import Image,ImageFilter
def go(f):
    n=os.path.basename(f).split('_0.55')[0]; im=Image.open(f).convert('RGB'); w,h=360,round(360*im.height/im.width)
    im=im.resize((w,h),Image.BOX).filter(ImageFilter.UnsharpMask(1,60,2)); im=im.quantize(128,method=Image.Quantize.MEDIANCUT,dither=0).resize((w*2,h*2),0); im.save(f'../repo/art/backgrounds/{n}.png',optimize=True); return n
print(list(ThreadPoolExecutor(6).map(go,sorted(glob.glob(sys.argv[1]+'/*_0.55_1.png')))))
