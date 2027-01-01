"""python anim.py c01 : chars/c01/{front,fl,left,bl,back}.png → chars/c01/clips/<방향>_<동작>/NN.png"""
import sys, os, time
from comfy import *
from build import cutout
def bbox(a):
    import numpy as np
    ys,xs=np.where(a[...,3]>0); return xs.min(),ys.min(),xs.max()+1,ys.max()+1
W=640; TALL=330; FOOT=560
NEG='blurry, motion blur, camera movement, zoom, camera pan, turning around, rotating body, extra limbs, two swords, background change, scenery, text, glow, particles, smoke, 3d render, undressing'
VIEW={'front':'facing the viewer','fl':'in three-quarter view facing the lower left','left':'in side view facing left','bl':'seen from behind at a three-quarter angle, always heading to the left side of the image, left arm and sword side always visible, never turning its back fully','back':'seen from directly behind, facing away from the viewer'}
ACT={
'walk':(33,'walks in place on a treadmill, clear walk cycle, knees lift high, the left and right legs alternate with big steps, free arm swings, cape sways. {W} stays lowered in the hand.'),
'attack':(33,'performs one fast powerful attack: {A}, then returns to the ready stance. Dynamic anime key poses, strong body twist, knees bent.'),
'skill':(33,'performs a special move: first crouches low gathering power, then {S}, then lands back in the ready stance.'),
'hit':(17,'gets hit hard and recoils: the head and upper body jerk backward away from the blow, knees buckle, eyes squeezed shut in pain, cape and hair flutter.')}
WEAPON={'c01':('The sword','raises the longsword high overhead with both hands, then slashes it down in a wide arc forward','jumps up high with the longsword raised straight to the sky, then strikes downward')}
def place(im):
    a=cutout(im.convert('RGB')); x0,y0,x1,y1=bbox(a); s=TALL/(y1-y0)
    hy=int(y0+(y1-y0)*.25); xs=__import__('numpy').where(a[hy,:,3]>0)[0]; cx=(xs.min()+xs.max())/2   # 머리 중심을 가로 기준으로
    bg=im.getpixel((3,3)); c=Image.new('RGB',(W,W),bg); j=im.convert('RGB').resize((round(im.width*s),round(im.height*s)),3)
    c.paste(j,(round(W/2-cx*s),round(FOOT-y1*s))); return c
def prompt(cid,d,act):
    w,a,s=WEAPON[cid]
    return f'2D anime chibi game character {VIEW[d]}, '+ACT[act][1].format(W=w,A=a,S=s)+' The character always keeps the same facing direction and stays in the center. Static locked camera, flat plain light gray background, clean flat cel shaded 2D animation, sharp outlines.'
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
