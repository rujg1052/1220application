"""python bake.py : raw/ 원화 → art/cover/*.webp (분홍 배경 지우기, 여백 자르기, 크기 줄이기)"""
import os, json, numpy as np
from PIL import Image, ImageOps
from scipy import ndimage as ni
from mapkit import hsv
REPO=os.environ.get('REPO','../repo'); OUT=REPO+'/art/cover'; os.makedirs(OUT,exist_ok=True)
def key(path,hole=40,glow=False):
    a=np.asarray(Image.open(path).convert('RGB')).astype(float); e=np.concatenate([a[:8].reshape(-1,3),a[:,:8].reshape(-1,3),a[:,-8:].reshape(-1,3)]); bg=np.median(e,0)
    h,s,v=hsv(a); bh,bs,bv=(float(x[0]) for x in hsv(bg[None])); dh=np.abs((h-bh+180)%360-180)
    like=(np.abs(a-bg).max(-1)<34)|((dh<11)&(s>bs*.72)&(v>.25))                      # 배경색과 그 그림자
    lb,n=ni.label(like); ids=np.unique(np.r_[lb[0],lb[:,0],lb[:,-1]]); out=np.isin(lb,ids[ids>0])
    rest=like&~out; lb,n=ni.label(rest)
    if n: sz=ni.sum(rest,lb,range(1,n+1)); out|=np.isin(lb,1+np.where(sz>hole)[0])
    m=~ni.binary_dilation(out,iterations=2); lb,n=ni.label(m); sz=ni.sum(m,lb,range(1,n+1)); m=np.isin(lb,1+np.where(sz>max(60,sz.max()*.002))[0])
    al=np.clip(ni.gaussian_filter(m.astype(float),.8)*1.6-.45,0,1)
    # 가장자리에 밴 분홍빛을 안쪽 색으로 바꿈
    core=ni.binary_erosion(m,iterations=3); i=ni.distance_transform_edt(~core,return_distances=False,return_indices=True); near=a[i[0],i[1]]
    spill=(dh<32)&(s>.3)&~core; a=np.where(spill[...,None],near,a)
    if glow: h2,s2,_=hsv(a); al=np.where((h2>245)&(h2<345)&(s2>.1),0,al)               # 수정 둘레에 남은 보랏빛
    return Image.fromarray(np.dstack([a,al*255]).astype('uint8'),'RGBA')
def save(im,name,h=None,w=None,q=88):
    b=im.getchannel('A').point(lambda v:255*(v>20)).getbbox(); im=im.crop(b); k=min(1,(h/im.height) if h else (w/im.width)); im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS)
    im.save(f'{OUT}/{name}.webp',quality=q,method=6); print(name,im.size,os.path.getsize(f'{OUT}/{name}.webp')//1024,'KB',[round(x*k) for x in b]); return im
P={}
P['c01_aim']=save(ImageOps.mirror(key('raw/f_body_2.png',glow=True)),'c01_aim',h=900)
P['c01_cover']=save(key('raw/f_crouch_2.png',glow=True),'c01_cover',h=800)
P['c01_reload']=save(ImageOps.mirror(key('raw/f_reload_1.png',glow=True)),'c01_reload',h=760)
P['gun']=save(key('raw/gunA_2.png'),'crossbow',h=440)
for n,f,h in (('slime','m_slime3_1',330),('bat','m_bat2_1',330),('knight','m_knight_1',520),('archer','m_archer_1',460),('boss','m_boss_2',820)): P[n]=save(key(f'raw/{f}.png'),n,h=h)
P['wall']=save(key('raw/wall_2.png'),'wall',w=1200)
b=Image.open('raw/bg_2.png').convert('RGB'); b.save(f'{OUT}/field.webp',quality=86,method=6); print('field',b.size,os.path.getsize(f'{OUT}/field.webp')//1024)
f=Image.open(REPO+'/art/expressions/c01/portrait.png').convert('RGBA').resize((160,160),Image.LANCZOS); f.save(f'{OUT}/c01_face.webp',quality=88,method=6)
W=Image.new('RGB',(2000,1000),(60,110,70)); x=0;y=0
for n,i in P.items():
    i=i.copy(); i.thumbnail((395,490)); W.paste(i,(x,y),i); x+=400
    if x>=2000: x=0;y+=500
W.save('s7.png')
