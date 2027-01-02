"""python bake_ui.py : UI 원화 → art/frames(늘어나는 틀 9조각) · art/hud(전투 화면) · art/ui(아이콘). 도트 하나 = 화면 1px, 또렷하게 3배로 저장"""
import os,sys; from mapkit import *
A='../repo/art/'; X=3
def up(a,f,k=X): os.makedirs(os.path.dirname(f),exist_ok=True); i=Image.fromarray(a); i=i.resize((i.width*k,i.height*k),0); i.quantize(128,method=Image.Quantize.FASTOCTREE,dither=0).save(f,optimize=True) if a.shape[-1]==4 and (a[...,3]%255==0).all() else i.save(f,optimize=True)
def shape(n,**k):
    """그림자(배경보다 어두운 분홍)를 뺀 뒤 도트로"""
    o=max(parts(cut(f'raw/{n}_1.png',magenta=True),gap=2,mn=3000),key=lambda p:p.shape[0]*p.shape[1]); return dot(o,line=.35,**k)
def hue(a,dh,s=1.0,v=1.0):
    h,sa,va=hsv(a[...,:3].astype(float)); h=((h+dh)%360)/60; sa=np.clip(sa*s,0,1); va=np.clip(va*v,0,1); i=np.floor(h).astype(int)%6; f=h-np.floor(h); p,q,t=va*(1-sa),va*(1-f*sa),va*(1-(1-f)*sa)
    R=np.choose(i,[va,q,p,p,t,va]); G=np.choose(i,[t,va,va,q,p,p]); B=np.choose(i,[p,p,t,va,va,q]); o=a.copy(); o[...,:3]=np.dstack([R,G,B])*255; return o
def nine(a,name,c,face=None):
    """모서리 c, 변은 가운데쯤의 대표 한 줄, 속은 세로로만 변하는 색 → 어떤 크기로 늘려도 깨끗함"""
    H,W=a.shape[:2]; x0,x1=int(W*.22),int(W*.4); y0,y1=int(H*.3),int(H*.45); med=lambda b,ax:np.median(b.astype(float),ax,keepdims=True).astype('uint8')
    a=a.copy(); T,B=med(a[:c,x0:x1],1),med(a[-c:,x0:x1],1); L,R=med(a[y0:y1,:c],0),med(a[y0:y1,-c:],0); M=med(a[c:-c,x0:x1],1)
    if face is not None: t=np.linspace(0,1,len(M))[:,None,None]; M=np.dstack([np.array(face[0])*(1-t)+np.array(face[1])*t,np.full((len(M),1,1),255)]).astype('uint8')
    for e in (T,B): e[...,3]=np.where(e[...,3]>127,255,0)
    def even(q,tb,lr):
        # 모서리 속 색을 옆 조각과 같게 (테두리·장식은 그대로)
        q=q.copy(); qf=q[...,:3].astype(float); e=M[0 if tb is T else -1,0,:3].astype(float); flat=(np.abs(qf-e).max(-1)<(70 if name in('paper','violet') else 42))&(q[...,3]>0); q[flat,:3]=np.broadcast_to(tb[...,:3],q[...,:3].shape)[flat]; d=np.abs(q[...,:3].astype(float)-e).max(-1); return q
    tl,tr,bl,br=even(a[:c,:c],T,L),even(a[:c,-c:],T,R),even(a[-c:,:c],B,L),even(a[-c:,-c:],B,R); a[:c,:c],a[:c,-c:],a[-c:,:c],a[-c:,-c:]=tl,tr,bl,br
    for k,v in dict(tl=a[:c,:c],tr=a[:c,-c:],bl=a[-c:,:c],br=a[-c:,-c:],t=T,b=B,l=L,r=R,c=M).items(): up(v,f'{A}frames/{name}_{k}.png')
def solid(o):
    """배경과 이어지지 않은 구멍은 메움 (보라색 물약이 배경색으로 지워지지 않게)"""
    o=o.copy(); o[...,3]=ni.binary_fill_holes(o[...,3]>0)*255.; return o
if __name__=='__main__':
    g=shape('u_btn',h=58); q=shape('u_btnq',h=58); c=12
    nine(g,'gold',c); nine(hue(g,168,.75,.98),'blue',c); nine(hue(g,-26,1.05,1.02),'red',c); nine(hue(g,0,.1,.62),'gray',c); nine(q,'violet',c)
    nine(shape('u_panel',w=170),'panel',24); nine(shape('u_paper',w=150),'paper',22); nine(shape('u_plate',w=190),'plate',20)
    for n,f,w in (('ring',None,128),('stick','u_stick',128),('knob','u_knob',64)):
        if n!='ring': a=shape(f,w=w)
        else:
            a=np.asarray(Image.open('raw/u_ring_1.png').convert('RGB')).astype(float); h,s,v=hsv(a); brass=(h>20)&(h<65)&(s>.22); y,x=np.where(ni.binary_opening(brass,iterations=3)); cy,cx=(y.min()+y.max())/2,(x.min()+x.max())/2
            m=ni.binary_closing(ni.binary_opening(brass,iterations=2),iterations=8); yy,xx=np.mgrid[:a.shape[0],:a.shape[1]]; r=np.hypot(yy-cy,xx-cx); lb,_=ni.label(m); k=np.bincount(lb[m]).argmax(); m=lb==k; m=ni.binary_dilation(m,iterations=3); a=dot(np.dstack([a,m*255.]),w=w,line=.4)
        up(a,f'{A}hud/{n}.png',2)
    I={'i_1':['adventure','attend','back','coin','dev','eye'],'i_2':['gacha','gem','home','info','mail','mission'],'i_3':['potion','roster','stamina','star','sword','lamp']}
    for f,ns in I.items():
        ps=parts(solid(cut(f'raw/{f}_1.png',magenta=True)),gap=6,mn=2500); print(f,len(ps))
        for n,p in zip(ns,ps):
            p=trim(p); k=44/max(p.shape[:2]); d=dot(p,h=max(1,round(p.shape[0]*k)),n=32,line=.3); Z=np.zeros((48,48,4),'uint8'); H,W=d.shape[:2]; Z[(48-H)//2:(48-H)//2+H,(48-W)//2:(48-W)//2+W]=d; up(Z,f'{A}ui/{n}.png')
    # 캐릭터 아이콘은 루의 전투 도트 얼굴을 그대로
    h=np.asarray(Image.open(A+'heroes/c01.png').convert('RGBA'))[:96,384:480]; ys,xs=np.where(h[...,3]>0); y0=ys.min(); Z=np.zeros((48,48,4),'uint8'); f=h[y0:y0+44,26:70]; Z[2:46,2:46]=f; up(Z,f'{A}ui/roster.png')
    # 사진틀: 창 틀에서 속을 비움
    for k in ('tl','t','tr','l','r','bl','b','br'):
        p=np.asarray(Image.open(f'{A}frames/panel_{k}.png').convert('RGBA')).copy(); f=p[...,:3].astype(int); h,s,v=hsv(f.astype(float)); m=(v<115)&(h>200)&(h<260); p[m]=0; Image.fromarray(p).save(f'{A}frames/photo_{k}.png',optimize=True)
    # 전투 화면의 작은 판: 켜짐·꺼짐 알약, 체력 틀
    def flat(name,w,h,c):
        Z=Image.new('RGBA',(w,h)); g=lambda k:Image.open(f'{A}frames/{name}_{k}.png').convert('RGBA')
        for k,(x,y,ww,hh) in dict(c=(c,c,w-2*c,h-2*c),t=(c,0,w-2*c,c),b=(c,h-c,w-2*c,c),l=(0,c,c,h-2*c),r=(w-c,c,c,h-2*c),tl=(0,0,c,c),tr=(w-c,0,c,c),bl=(0,h-c,c,c),br=(w-c,h-c,c,c)).items(): Z.alpha_composite(g(k).resize((ww,hh),0),(x,y))
        return np.asarray(Z)
    up(flat('gold',54,30,12),f'{A}hud/pill_on.png',2); up(flat('violet',54,30,12),f'{A}hud/pill_off.png',2)
    b=shape('u_bar',w=210); up(b,f'{A}hud/hpbar.png',2); yy=b.shape[0]//2; navy=(b[yy,:,2].astype(int)>b[yy,:,0]+12); x=np.where(navy)[0]; col=b[:,b.shape[1]//2]; y=np.where(col[:,2].astype(int)>col[:,0]+12)[0]; print('hpbar',b.shape,'inner x',x.min(),x.max(),'y',y.min(),y.max())
    for n in('ring','stick','knob'):
        a=np.asarray(Image.open(f'{A}hud/{n}.png').convert('RGBA')); m=a[a.shape[0]//2,:,3]>0; print(n,a.shape, 'hole' , np.where(~m)[0][[0,-1]] if (~m).any() else None)
