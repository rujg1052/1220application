"""python build.py c01 : 고른 프레임(chars/<id>/pick.json)을 96px 도트로 바꿔 18×8 시트로"""
import sys, json, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ni
def cutout(im,tol=22):
    """가장자리와 이어진 배경(밝게 번진 빛 포함) + 다리·망토 사이에 갇힌 배경을 지우고, 윤곽 밖 흐린 테두리 2px도 걷어냄"""
    a=np.asarray(im).astype(int); e=np.concatenate([a[:5].reshape(-1,3),a[:,:5].reshape(-1,3),a[:,-5:].reshape(-1,3)]); bg=np.median(e,0)
    d=np.abs(a-bg).max(2); sat=a.max(2)-a.min(2); like=(d<tol)|((a.min(2)>=bg.min()-4)&(sat<16))
    lb,_=ni.label(like); ids=np.unique(np.concatenate([lb[0],lb[-1],lb[:,0],lb[:,-1]])); out=np.isin(lb,ids[ids>0])
    hole=(d<12)&~out; hole=ni.binary_propagation(ni.binary_erosion(hole,iterations=3),mask=hole); out|=hole
    for _ in range(2): out|=ni.binary_dilation(out)&(d<70)&(sat<30)
    lb,n=ni.label(~out,np.ones((3,3)));
    if n>1: sz=ni.sum(~out,lb,range(1,n+1)); out|=np.isin(lb,1+np.where(sz<400)[0])        # 떠다니는 먼지
    return np.dstack([a.astype('uint8'),np.where(out,0,255).astype('uint8')])
DIRS=['front','fl','left','bl','back']; TALL=72; SC=TALL/330; FOOT=560; CELL=96; GY=88
def load(cid,d,act,k): 
    return cutout(Image.open(f'chars/{cid}/{d}_640.png' if act=='base' else f'chars/{cid}/clips/{d}_{act}/{k:02d}.png').convert('RGB'),22)
def down(a,dx=0,dy=0):
    """원본에서 칸에 해당하는 사각형을 영역 평균으로 축소"""
    n=CELL/SC; x0=320-n/2-dx; y0=FOOT-GY/SC-dy; im=a.astype(float); al=im[...,3:]/255
    pm=np.dstack([im[...,:3]*al,al*255]); N=round(n); X=round(x0); Y=round(y0)
    c=np.zeros((N,N,4)); H,W=a.shape[:2]; sx,sy,ex,ey=max(0,X),max(0,Y),min(W,X+N),min(H,Y+N); c[sy-Y:ey-Y,sx-X:ex-X]=pm[sy:ey,sx:ex]
    ch=np.dstack([np.asarray(Image.fromarray(c[...,k].astype('float32')).resize((CELL,CELL),Image.BOX)) for k in range(4)])
    A=ch[...,3]/255; rgb=ch[...,:3]/np.maximum(A,.02)[...,None]; m=A>=.45
    bl=np.dstack([np.asarray(Image.fromarray((ch[...,k]).astype('float32')).filter(ImageFilter.BoxBlur(1)) if 0 else _blur(ch[...,k])) for k in range(4)])
    soft=bl[...,:3]/np.maximum(bl[...,3]/255,.05)[...,None]; df=rgb-soft; rgb=np.clip(rgb+np.where(df<0,df*.55,df*.15),0,255)     # 눈·갑옷 경계를 또렷하게
    g=rgb.mean(2,keepdims=True); rgb=np.clip((g+(rgb-g)*1.2-118)*1.06+118,0,255)
    clip=int((a[:max(0,Y),:,3]>0).sum()+(a[:,:max(0,X),3]>0).sum()+(a[:,X+N:,3]>0).sum())
    return rgb,m,clip
def _blur(x):
    p=np.pad(x,1,mode='edge'); return sum(p[i:i+CELL,j:j+CELL] for i in range(3) for j in range(3))/9
def clean(m):
    """외톨이 점 지우고 1px 구멍 메움"""
    p=np.pad(m,1).astype(int); nb=sum(p[1+i:97+i,1+j:97+j] for i in(-1,0,1) for j in(-1,0,1) if i or j); return (m&(nb>=2))|(~m&(nb>=7))
def snap(rgb, pal):
    w = np.array([2,4,3.0]); d = ((rgb[...,None,:]-pal)**2*w).sum(-1); return pal[d.argmin(-1)]

def make_palette(fr,n=40,extra=10):
    px=np.concatenate([r[m] for r,m in fr]); rng=np.random.default_rng(0); px=px[rng.permutation(len(px))[:60000]]
    q=Image.fromarray(px.astype('uint8')[None]).quantize(n,method=Image.Quantize.MEDIANCUT,kmeans=4); pal=np.array(q.getpalette()[:n*3]).reshape(-1,3).astype(float)
    for _ in range(extra):                               # 눈동자처럼 면적은 작아도 눈에 띄는 색을 따로 확보
        e=((px[:,None]-pal)**2).sum(-1).min(1); far=px[e>=np.quantile(e,.997)]; c=far[rng.integers(len(far))]; near=px[((px-c)**2).sum(1)<900]; pal=np.vstack([pal,near.mean(0)])
    return pal
def finish(rgb,m,pal):
    c=np.concatenate([snap(rgb[i:i+24],pal) for i in range(0,96,24)]).astype(float); o=np.zeros((96,96,4),'uint8'); o[m,:3]=c[m]; o[m,3]=255
    p=np.pad(m,1); edge=m&~(p[:-2,1:-1]&p[2:,1:-1]&p[1:-1,:-2]&p[1:-1,2:]); lum=c.mean(2); bright=m&(lum>135)&(c.max(2)-c.min(2)<45)
    nb=ni.convolve(bright.astype(int),np.ones((3,3)),mode='constant'); bright&=nb>=3
    e=edge&~bright; o[e,:3]=c[e]*.4+np.array([13,9,24])*.6
    b=edge&bright; u=np.zeros_like(m); u[1:]=b[:-1]; u&=~m; o[u]=(30,28,48,255)      # 칼날 아래 1px 그림자: 밝은 땅에서도 칼이 보이게
    return o
def arc(o,cx,cy,r,a0,a1,w,cols,front=False):
    """칼 궤적: a0(꼬리)→a1(칼날 쪽)으로 갈수록 두꺼워지는 초승달. 캐릭터 뒤에 깖"""
    yy,xx=np.mgrid[0:96,0:96]; rr=np.hypot(xx-cx,yy-cy); th=np.degrees(np.arctan2(cy-yy,xx-cx))%360; t=((th-a0)%360)/((a1-a0)%360)
    o=o.copy(); free=o[...,3]==0
    for k,c in enumerate(cols):
        ww=w*np.sin(np.clip(t,0,1)**1.5*np.pi*.62)*(1-k/len(cols)); hit=(t<=1)&(rr<=r-k*.6)&(rr>=r-k*.6-ww)&(ww>.6); o[hit&(free|front)]=(*c,255)
    return o
def spark(o,x,y,n,c,core=(255,255,255)):
    for k in range(-n,n+1):
        for X,Y in((x+k,y),(x,y+k)):
            if 0<=X<96 and 0<=Y<96: o[Y,X]=(*(core if abs(k)<=n//2 else c),255)
    return o
def idle(o,waist,neck):
    """숨쉬기: 내쉼(상체 1px 내려감) → 어깨 먼저 → 가득. 허리 아래는 그대로"""
    lo=o.copy(); lo[1:waist]=o[0:waist-1]; lo[0]=0
    mid=o.copy(); mid[1:neck]=o[0:neck-1]; mid[0]=0
    return lo,mid,o
def blink(o,boxes,skin,line,dy=0):
    o=o.copy()
    for x0,y0,x1,y1 in boxes: o[y0+dy:y1+dy,x0:x1,:3]=skin; o[y1-1+dy,x0:x1,:3]=line
    return o
def save_p(a,path):
    """색을 그대로 둔 채 팔레트 PNG로(0번 = 투명)"""
    f=a.reshape(-1,4); on=f[:,3]>0; c,inv=np.unique(f[on][:,:3],axis=0,return_inverse=True); assert len(c)<256
    ix=np.zeros(len(f),'uint8'); ix[on]=inv.ravel()+1; im=Image.fromarray(ix.reshape(a.shape[:2])).convert('P'); im.putpalette([0,0,0]+c.ravel().tolist()); im.save(path,transparency=0,optimize=True)
def main(cid):
    P=json.load(open(f'chars/{cid}/pick.json')); cfg=json.load(open(f'chars/{cid}/cfg.json')); raw={}; warn=[]
    for d in DIRS:
        r,m,c=down(load(cid,d,'base',0)); raw[d,'base',0]=(r,clean(m))
        for act in ('walk','attack','skill','hit'):
            for i,p in enumerate(P[act][d]):
                a,k,dx,dy=(act,p,0,0) if isinstance(p,int) else p
                r,m,c=down(load(cid,d,a,k),dx/SC,dy/SC); raw[d,act,i]=(r,clean(m))
                if c>150: warn.append((d,act,i,c))
    pal=make_palette(list(raw.values())); fin={k:finish(r,m,pal) for k,(r,m) in raw.items()}
    sheet=np.zeros((768,1728,4),'uint8'); rows={}
    for d in DIRS:
        lo,mid,hi=idle(fin[d,'base',0],cfg['waist'],cfg['neck']); bl=blink(lo,cfg['eyes'].get(d,[]),cfg['skin'],cfg['lash'])
        fx=cfg.get('fx',{}).get(d)
        if fx:
            cx,cy,r,a0,a1,a2=fx; W=[tuple(x) for x in cfg['slash']]; G=[tuple(x) for x in cfg['glow']]
            fin[d,'attack',1]=arc(fin[d,'attack',1],cx,cy,r,a0,a1,9,W); fin[d,'attack',2]=arc(fin[d,'attack',2],cx,cy,r,a1-25,a2,6,W)
            f=arc(fin[d,'skill',2],cx,cy+8,min(r+3,44),a0-25,a2+20,12,G)
            for x,y,n in((12,24,3),(78,30,2),(20,74,2),(84,58,3),(60,10,2)): f=spark(f,x,y,n,G[1])
            fin[d,'skill',2]=f; f=fin[d,'skill',0].copy()
            for x,y,n in((14,40,2),(82,46,2),(70,20,1)): f=spark(f,x,y,n,G[1])
            fin[d,'skill',0]=f
        rows[d]=[fin[d,'walk',i] for i in range(4)]+[lo,mid,hi,bl]+[fin[d,a,i] for a,n in(('attack',4),('skill',4),('hit',2)) for i in range(n)]
    order=[('front',0),('fl',0),('left',0),('bl',0),('back',0),('bl',1),('left',1),('fl',1)]
    for y,(d,flip) in enumerate(order):
        for x,o in enumerate(rows[d]): sheet[y*96:y*96+96,x*96:x*96+96]=o[:,::-1] if flip else o
    im=Image.fromarray(sheet); save_p(sheet,f'chars/{cid}/sheet.png'); print('잘린 픽셀(원본 기준):',warn); print('색 수',len(np.unique(sheet[sheet[...,3]>0][:,:3],axis=0)))
    bg=Image.new('RGBA',im.size,(74,84,94,255)); bg.alpha_composite(im); bg=bg.convert('RGB'); bg.save(f'chars/{cid}/view.png')
    for n,(a,b) in {'A':(0,8),'B':(8,18)}.items(): bg.crop((a*96,0,b*96,480)).resize(((b-a)*192,960),0).save(f'chars/{cid}/view{n}.png')
    bg.crop((384,0,864,96)).resize((1920,384),0).save(f'chars/{cid}/face.png')
if __name__=='__main__': main(sys.argv[1])
