"""python bake.py : raw/ 원화 → out/<테마>/ (atlas.png + frames.json + 바닥들). 크기 단위는 캐릭터와 같은 도트(키 72)"""
import json,os,sys
from mapkit import *
W='raw/{}_1.png'
def one(f,h,**k): return lambda: dot(cut(W.format(f)),h,**k)
_c={}
GAP={'f_bush':4,'a_prop':5}
def part(f,i,h=None,w=None,**k):
    def g():
        if f not in _c: _c[f]=parts(cut(W.format(f),halo=f in('f_prop','a_prop')) if not f.endswith(('small','bush')) or f[0] in 'rs' else cutkeep(W.format(f)),gap=GAP.get(f,13))
        return dot(_c[f][i],h,w,**k)
    return g
def cutkeep(p):
    """흰 꽃잎처럼 배경과 같은 밝은 색이 안에 있는 그림: 가장자리와 이어진 배경만 지움"""
    a=np.asarray(Image.open(p).convert('RGB')).astype(float); bg=np.median(a[:8].reshape(-1,3),0); d=np.abs(a-bg).max(-1); lb,_=ni.label(d<9); ids=np.unique(np.r_[lb[0],lb[-1],lb[:,0],lb[:,-1]]); out=np.isin(lb,ids[ids>0])
    return np.dstack([a,np.where(ni.binary_dilation(out),0,255.)])
S={}
S['forest']=dict(tree1=one('f_tree1',172),tree2=one('f_tree2',176),tree3=one('f_tree3',164),tree4=one('f_tree4',178),tree5=one('f_tree5',166),
 bush1=part('f_bush',0,46),bush2=part('f_bush',1,46),bush3=part('f_bush',2,48),fern=part('f_bush',3,36),tall=part('f_bush',4,38),sapling=part('f_bush',5,42),
 rock=part('f_prop',0,46),stump=part('f_prop',1,44),log=part('f_prop',2,w=64),mush=part('f_prop',3,36),mush2=part('f_prop',3,18),sign=part('f_prop',4,54),lamp=part('f_prop',5,78),bigrock=part('f_prop',0,78),
 flower1=part('f_small',0,28),flower2=part('f_small',1,27),flower3=part('f_small',2,26),flower4=part('f_small',3,28),pebble=part('f_small',4,w=30),tuft=part('f_small',5,18),
 fence=part('f_prop2',0,40),crate=part('f_prop2',1,42),barrel=part('f_prop2',2,46),cart=part('f_prop2',4,50),shrine=part('f_prop2',5,62))
S['autumn']=dict(tree1=one('a_tree1',172),tree2=one('a_tree2',170),tree3=one('a_tree3',170),tree4=one('a_tree4',158),tree5=one('a_tree5',178),
 bush1=part('a_bush',0,46),bush2=part('a_bush',1,46),bush3=part('a_bush',2,46),fern=part('a_bush',3,36),tall=part('a_bush',4,40),sapling=part('a_bush',5,42),
 rock=part('a_prop',0,46),stump=part('a_prop',1,46),log=part('a_prop',2,w=64),pumpkins=part('a_prop',3,38),sign=part('a_prop',4,54),lamp=part('a_prop',5,76),pumpkin=part('a_prop',6,30),bigrock=part('a_prop',0,78),
 leaves1=part('a_small',0,w=32),leaves2=part('a_small',1,w=32),mush=part('a_small',2,20),flower1=part('a_small',3,26),pebble=part('a_small',4,w=32),tuft=part('a_small',-1,20))
S['ruin']=dict(tree1=one('r_tree1',158),tree2=one('r_tree2',96),tree3=one('r_tree3',126),tree4=one('r_tree4',140),tree5=one('r_tree5',164),
 rubble=part('r_prop',0,w=56),crystal=part('r_prop',1,50),brazier=part('r_prop',2,58),urn=part('r_prop',3,38),barrel=part('r_prop',-2,46),block=part('r_prop',-1,40),bigcrystal=part('r_prop',1,92),bigrubble=part('r_prop',0,w=88),
 moss=part('r_small',0,w=34),fern=part('r_small',1,34),chips=part('r_small',2,w=30),mush=part('r_small',3,24),reed=part('r_small',4,34),ivy=part('r_small',-1,30),torch=one('r_torch',54))
S['sky']=dict(tree1=one('s_tree1',168),tree2=one('s_tree2',168),tree3=one('s_tree3',162),tree4=one('s_tree4',96),tree5=one('s_tree5',112),
 crystal=part('s_prop',0,48),lamp=part('s_prop',1,62),block=part('s_prop',2,40),bush=part('s_prop',3,44),star=part('s_prop',4,52),puff=part('s_prop',5,w=62),bigcrystal=part('s_prop',0,88),
 flower1=part('s_small',0,26),flower2=part('s_small',1,26),grass=part('s_small',2,24),shard=part('s_small',4,16),chips=part('s_small',9,w=24))
G={'forest':dict(ground=('g_f2_2',384),path=('p_f_1',256)),'autumn':dict(ground=('g_a2_1',384),path=('p_a_1',256)),
 'ruin':dict(ground=('g_r2_1',384),path=('p_r_1',256),wall=('g_r2_2',256),face=('f_r_1',256),water=('w_r2_1',256)),
 'sky':dict(ground=('g_s_1',384),path=('p_s_1',256),wall=('t_s_1',320),water=('w_s_1',320))}
OPT={'g_f2_2':dict(tone=(104,160,78),con=.85),'g_a2_1':dict(tone=(158,134,72),con=.9),'p_f_1':dict(tone=(186,152,104),con=.8),'p_a_1':dict(tone=(104,78,56)),
 'g_r2_1':dict(tone=(84,98,122),con=.8),'g_r2_2':dict(tone=(56,62,84),con=.7),'f_r_1':dict(tone=(74,84,110),con=.9),'w_r2_1':dict(tone=(28,76,96)),'p_r_1':dict(tone=(122,34,40)),
 'g_s_1':dict(tone=(214,208,232),con=.75),'p_s_1':dict(tone=(226,188,104),con=.7),'t_s_1':dict(con=.8),'w_s_1':dict(tone=(120,168,232),con=.7)}
def pack(ims,w=640):
    o=sorted(ims.items(),key=lambda t:-t[1].shape[0]); x=y=rh=0; fr={}
    for n,i in o:
        h,wd=i.shape[:2]
        if x+wd+2>w: x=0; y+=rh+2; rh=0
        fr[n]=[x,y,wd,h]; x+=wd+2; rh=max(rh,h)
    A=np.zeros((y+rh,w,4),'uint8')
    for n,i in ims.items(): x,y,wd,h=fr[n]; A[y:y+h,x:x+wd]=i
    return A,fr
def save(a,f):
    """투명색 하나 + 255색 팔레트 PNG (파일 크기 줄이기)"""
    if a.shape[-1]==3: Image.fromarray(a).quantize(64,method=Image.Quantize.MEDIANCUT,kmeans=1,dither=0).save(f,optimize=True); return
    m=a[...,3]>0; q=Image.fromarray(a[m][:,:3][None]).quantize(250,method=Image.Quantize.MEDIANCUT,kmeans=3,dither=0); idx=np.full(m.shape,255,'uint8'); idx[m]=np.asarray(q)[0]
    p=Image.fromarray(idx,'P'); pal=q.getpalette()[:750]; p.putpalette(pal+[0]*(768-len(pal))); p.save(f,transparency=255,optimize=True)
if __name__=='__main__':
    for t in (sys.argv[1].split(',') if len(sys.argv)>1 else S):
        os.makedirs(f'../repo/art/map/{t}',exist_ok=True); A,fr=pack({n:f() for n,f in S[t].items()}); save(A,f'../repo/art/map/{t}/atlas.png')
        json.dump(fr,open(f'../repo/art/map/{t}/frames.json','w'),separators=(',',':'))
        for n,(f,s) in G[t].items(): save(tile(f'raw/{f}.png',s,flat=.7,**OPT.get(f,{})),f'../repo/art/map/{t}/{n}.png')
        print(t,A.shape,{f:os.path.getsize(f'../repo/art/map/{t}/{f}')//1024 for f in os.listdir(f'../repo/art/map/{t}')})
