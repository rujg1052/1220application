"""python detail.py <이름들> <denoise들> [seed] : 배경 구도는 두고 세부를 더함 (Z-Image i2i)"""
import sys,os,time; from gen import zimg; from comfy import *; from jobs import SC
ST='Masterpiece anime fantasy RPG background painting, intricate detail, crisp cel shading, rich textures, painterly lighting, deep atmosphere, no people, no text. Vertical scene: '
def i2i(img,p,dn,seed):
    g=zimg(ST+p,seed,*img.size); g['i']={'class_type':'LoadImage','inputs':{'image':upload(img)}}; g['e']={'class_type':'VAEEncode','inputs':{'pixels':['i',0],'vae':['v',0]}}; g['k']['inputs'].update(denoise=dn,steps=8); return g
if __name__=='__main__':
    os.makedirs('bg2',exist_ok=True); t=time.time(); sd=int(sys.argv[3]) if len(sys.argv)>3 else 1
    for n in (SC if sys.argv[1]=='all' else sys.argv[1].split(',')):
        for dn in map(float,sys.argv[2].split(',')):
            f=f'bg2/{n}_{dn}_{sd}.png'
            if os.path.exists(f): continue
            src=f'raw/bg_{n}_1.png'; im=Image.open(src if os.path.exists(src) else f'../bgsrc/{n}.png').convert('RGB').resize((688,1536),Image.LANCZOS); run(i2i(im,SC[n],dn,sd))[0].save(f); print(n,dn,round(time.time()-t),flush=True)
