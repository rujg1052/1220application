"""python anim.py c01 : chars/c01/{front,fl,left,bl,back}.png → chars/c01/clips/<방향>_<동작>/NN.png"""
import sys, os, time
from comfy import *
from build import cutout
def bbox(a):
    import numpy as np
    ys,xs=np.where(a[...,3]>0); return xs.min(),ys.min(),xs.max()+1,ys.max()+1
W=640; TALL=330; FOOT=560
NEG='blurry, motion blur, camera movement, zoom, camera pan, turning around, rotating body, extra limbs, two weapons, weapon changing shape, skirt lifting, background change, scenery, text, glow, particles, smoke, 3d render, undressing'
VIEW={'front':'facing the viewer','fl':'in three-quarter view facing the lower left','left':'in side view facing left','bl':'seen from behind at a three-quarter angle, always heading to the left side of the image, left arm and sword side always visible, never turning its back fully','back':'seen from directly behind, facing away from the viewer'}
ACT={
'walk':(33,'walks in place on a treadmill, clear walk cycle, knees lift high, the left and right legs alternate with big steps, free arm swings, cape sways. {K}'),
'attack':(33,'performs one fast powerful attack: {A}, then returns to the ready stance. Dynamic anime key poses, strong body twist, knees bent.'),
'skill':(33,'performs a special move: first crouches low gathering power, then {S}, then lands back in the ready stance.'),
'hit':(17,'gets hit hard and recoils: the head and upper body jerk backward away from the blow, knees buckle, eyes squeezed shut in pain, cape and hair flutter.')}
WEAPON={'c01':('The sword','raises the longsword high overhead with both hands, then slashes it down in a wide arc forward','jumps up high with the longsword raised straight to the sky, then strikes downward'),
'c02':('The bow','lifts the longbow, pulls the bowstring far back with the other hand, aims forward, then releases one arrow with a strong recoil','hops up with the bowstring fully drawn and shoots forward from the air'),
'c03':('The staff','raises the wooden staff overhead, then swings it down and thrusts the blue orb forward to cast a spell','lifts the staff straight up to the sky with both hands, then stamps its end on the ground'),
'c04':('The shield','pulls the big shield back, then steps in and bashes it forward with the whole body','raises the big shield high, then slams it down in front and braces behind it'),
'c05':('The dagger','pulls the dagger back across the body, then lunges low and slashes it forward in a fast wide arc','leaps forward with the dagger drawn back, then slashes across'),
'c06':('The staff','raises the ice staff overhead, then sweeps it down and points the crystal tip forward','lifts the ice staff straight up to the sky, then sweeps it down in front'),
'c07':('The spear','pulls the spear back with both hands, then thrusts it far forward with a deep lunge','jumps up high with the spear raised overhead, then stabs it downward'),
'c08':('The staff','raises the golden cross staff overhead with both hands, then swings it down and points the cross forward','lifts the golden cross staff straight up to the sky in prayer, then lowers it in front')}
def body(a):
    """무기를 뺀 몸의 왼·위·오른쪽·아래: 가는 자루를 깎아 끊고 가장 큰 덩어리만"""
    import numpy as np; from scipy import ndimage as ni
    m=a[...,3]>0; k=max(6,a.shape[0]//60); e=ni.distance_transform_edt(m)>k; lb,n=ni.label(e)
    big=lb==1+int(np.argmax(ni.sum(e,lb,range(1,n+1)))); big=(ni.distance_transform_edt(~big)<=k+1)&m
    ys,xs=np.where(big); return big,xs.min(),ys.min(),xs.max()+1,ys.max()+1
def place(im):
    import numpy as np
    big,x0,y0,x1,y1=body(cutout(im.convert('RGB'))); s=TALL/(y1-y0)
    hy=int(y0+(y1-y0)*.22); xs=np.where(big[hy])[0]; cx=(xs.min()+xs.max())/2   # 머리 중심을 가로 기준으로
    bg=im.convert('RGB').getpixel((3,3)); c=Image.new('RGB',(W,W),bg); j=im.convert('RGB').resize((round(im.width*s),round(im.height*s)),3)
    c.paste(j,(round(W/2-cx*s),round(FOOT-y1*s))); return c
def prompt(cid,d,act):
    w,a,s=WEAPON[cid]
    if act=='hit' and d in('bl','back'): return f'2D anime chibi game character {VIEW[d]}. The character staggers from a blow: knees buckle, shoulders hunch, head bows forward, hair and clothes flutter. The character keeps facing away the whole time, only the back of the head is visible, the face is never visible, the body never turns. Static locked camera, flat plain light gray background, clean flat cel shaded 2D animation, sharp outlines.'
    keep=w+(' stays lowered in the hand.' if cid=='c01' else ' is held still in the front arm, stretched out well in front of the body, in exactly the same upright position the whole time, never touching the head or hair.')
    return f'2D anime chibi game character {VIEW[d]}, '+ACT[act][1].format(K=keep,A=a,S=s)+' The character always keeps the same facing direction and stays in the center. Static locked camera, flat plain light gray background, clean flat cel shaded 2D animation, sharp outlines.'
if __name__=='__main__':
    cid=sys.argv[1]; only=sys.argv[2].split(',') if len(sys.argv)>2 else None; seed=int(sys.argv[3]) if len(sys.argv)>3 else 5
    t=time.time(); q=[]
    for act in ('attack','walk','skill','hit'):
        for d in ('left','front','back','fl','bl'):
            n=f'{d}_{act}'
            if only and n not in only: continue
            if not only and os.path.exists(f'chars/{cid}/clips/{n}.png'): continue
            p=place(Image.open(f'chars/{cid}/{d}.png')); p.save(f'chars/{cid}/{d}_640.png')
            q.append((n,(i2v_graph(upload(p),prompt(cid,d,act),NEG,seed=seed,w=W,h=W,length=ACT[act][0]))))
    for n,i in q:
        f=run(i); o=f'chars/{cid}/clips/{n}'; os.makedirs(o,exist_ok=True)
        for k,im in enumerate(f): im.save(f'{o}/{k:02d}.png')
        sheet([im.crop((70,60,570,600)) for im in f[::2]],9,220).save(f'chars/{cid}/clips/{n}.png'); print(n,len(f),round(time.time()-t),'s, free commit',round(commit_free_gb(),1),'GB',flush=True)
