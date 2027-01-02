"""맵 원화 → 캐릭터와 같은 도트 크기(키 72px 기준)로 줄이기, 이음매 없는 바닥 만들기"""
import numpy as np, colorsys
from PIL import Image
from scipy import ndimage as ni
def hsv(a):
    a=a/255.; mx=a.max(-1); mn=a.min(-1); d=mx-mn+1e-9; r,g,b=a[...,0],a[...,1],a[...,2]
    h=np.where(mx==r,(g-b)/d%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60; return h,(mx-mn)/np.maximum(mx,1e-6),mx
def cut(path,magenta=None,halo=False):
    a=np.asarray(Image.open(path).convert('RGB')).astype(float); e=np.concatenate([a[:6].reshape(-1,3),a[-6:].reshape(-1,3),a[:,:6].reshape(-1,3),a[:,-6:].reshape(-1,3)]); bg=np.median(e,0)
    h,s,v=hsv(a); d=np.abs(a-bg).max(-1); bh,bs,_=hsv(bg[None]); mag=bs[0]>.3 if magenta is None else magenta
    if mag: out=(np.abs((h-bh[0]+180)%360-180)<16)&(s>.22); out=ni.binary_dilation(out,iterations=2)|(d<30)
    else:
        like=(d<20)|((s<.07)&(v>.62)&(d<75)); lb,_=ni.label(like); ids=np.unique(np.r_[lb[0],lb[-1],lb[:,0],lb[:,-1]]); out=np.isin(lb,ids[ids>0])
        hole=(d<13)&~out; lb,n=ni.label(hole)                                  # 잎·가지 사이에 갇힌 배경
        if n: sz=ni.sum(hole,lb,range(1,n+1)); out|=np.isin(lb,1+np.where(sz>60)[0])
        out=ni.binary_dilation(out)
        if halo: out=ni.binary_propagation(out,mask=out|((v>.8)&(s<.42)))           # 등불 둘레의 흐린 빛
    return np.dstack([a,np.where(out,0,255.)])
def parts(im,gap=9,mn=900):
    """여러 개가 그려진 그림을 물건별로 나눔 (윗줄 왼쪽부터)"""
    m=im[...,3]>0; lb,n=ni.label(ni.binary_dilation(m,iterations=gap)); out=[]
    for k,sl in enumerate(ni.find_objects(lb),1):
        o=im[sl].copy(); o[...,3]*=(lb[sl]==k)
        if (o[...,3]>0).sum()>=mn: out.append((sl[0].start+sl[0].stop,sl[1].start,o))
    if not out: return []
    out.sort(key=lambda t:t[0]); rows=[[out[0]]]
    for t in out[1:]:
        (rows[-1].append(t) if abs(t[0]-rows[-1][0][0])<260 else rows.append([t]))
    return [t[2] for r in rows for t in sorted(r,key=lambda t:t[1])]
def trim(o):
    m=o[...,3]>0; lb,n=ni.label(m,np.ones((3,3)))
    if n>1: sz=ni.sum(m,lb,range(1,n+1)); o=o.copy(); o[...,3]*=np.isin(lb,1+np.where(sz>=max(40,sz.max()*.0015))[0]); m=o[...,3]>0
    y,x=np.where(m); return o[y.min():y.max()+1,x.min():x.max()+1]
def dot(o,h=None,w=None,n=40,line=.5,sat=1.06,con=1.04):
    """원하는 높이(또는 너비)의 도트로. 캐릭터 시트와 같은 방식: 영역 평균 → 경계 또렷하게 → 색 수 제한 → 어두운 외곽선"""
    o=trim(o); H,W=o.shape[:2]; k=(h/H) if h else (w/W); hh,ww=max(1,round(H*k)),max(1,round(W*k)); al=o[...,3:]/255; pm=np.dstack([o[...,:3]*al,al*255])
    ch=np.dstack([np.asarray(Image.fromarray(pm[...,c].astype('float32')).resize((ww,hh),Image.BOX)) for c in range(4)]); A=ch[...,3]/255; rgb=ch[...,:3]/np.maximum(A,.02)[...,None]; m=A>=.42
    bl=np.dstack([ni.uniform_filter(ch[...,c],3) for c in range(4)]); soft=bl[...,:3]/np.maximum(bl[...,3]/255,.05)[...,None]; df=rgb-soft; rgb=np.clip(rgb+np.where(df<0,df*.5,df*.2),0,255)
    g=rgb.mean(2,keepdims=True); rgb=np.clip((g+(rgb-g)*sat-118)*con+118,0,255)
    nb=ni.convolve(m.astype(int),np.ones((3,3)),mode='constant')-m; m=(m&(nb>=2))|(~m&(nb>=7)); rgb=quant(rgb,m,n)
    p=np.pad(m,1); edge=m&~(p[:-2,1:-1]&p[2:,1:-1]&p[1:-1,:-2]&p[1:-1,2:]); rgb[edge]=rgb[edge]*(1-line)+np.array([13,9,24])*line
    return np.dstack([rgb,m*255.]).astype('uint8')
def quant(rgb,m,n):
    px=rgb[m]; q=Image.fromarray(px.astype('uint8')[None]).quantize(n,method=Image.Quantize.MEDIANCUT,kmeans=2); r=rgb.copy(); r[m]=np.asarray(q.convert('RGB'))[0]; return r
def _seam(a,b,o):
    """겹친 o칸 안에서 두 그림이 가장 비슷한 선을 찾아 잇기 (왼쪽=b, 오른쪽=a)"""
    e=((a-b)**2).sum(-1); c=e.copy()
    for y in range(1,len(e)): p=np.pad(c[y-1],1,constant_values=1e12); c[y]+=np.minimum(np.minimum(p[:-2],p[1:-1]),p[2:])
    x=int(c[-1].argmin()); m=np.zeros(e.shape,bool)
    for y in range(len(e)-1,-1,-1):
        m[y,x:]=True
        if y: lo=max(0,x-1); x=lo+int(c[y-1,lo:x+2].argmin())
    return np.where(m[...,None],a,b)
def tile(path,S,zoom=1.0,o=None,n=28,con=1.0,flat=.0,tone=None):
    """S×S 이음매 없는 바닥. zoom이 크면 무늬가 작아짐, flat은 큰 명암 얼룩을 눌러 반복이 덜 보이게"""
    o=o or S//5; im=Image.open(path).convert('RGB'); q=int((S+o)/ (min(im.size)*.96)*1024*1.0) ; c=im.crop((20,20,im.width-20,im.height-20)).resize((round((S+o)*zoom),)*2,Image.LANCZOS); a=np.asarray(c).astype(float)[:S+o,:S+o]
    if flat: lo=np.dstack([ni.gaussian_filter(a[...,k],S/7,mode='reflect') for k in range(3)]); a=a-(lo-lo.mean((0,1)))*flat
    m=a.mean((0,1)); a=(a-m)*con+(np.array(tone,float) if tone else m)
    L=_seam(a[:,:o],a[:,S:S+o],o); a=np.concatenate([L,a[:,o:S]],1); t=_seam(a[:o].swapaxes(0,1),a[S:S+o].swapaxes(0,1),o).swapaxes(0,1); a=np.concatenate([t,a[o:S]],0)
    a=np.clip(a,0,255); return quant(a,np.ones(a.shape[:2],bool),n).astype('uint8')
