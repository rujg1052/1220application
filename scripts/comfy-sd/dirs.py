"""python dirs.py c02 3,8 [fl,left,bl,back] : 정면 원화 → 나머지 네 방향 후보"""
import sys,time
from front import *
HAIR={'c02':'long blonde hair','c03':'long blonde hair','c04':'black bob hair','c05':'black ponytail','c06':'long pale ice-blue hair','c07':'long red hair','c08':'long pale blonde hair'}
BACK={'c02':'the brown quiver with red-fletched arrows, the green tunic, brown shorts, black leggings and brown boots','c03':'the long blue hooded cape with gold trim and the brown boots',
'c04':'the white blouse sleeves, silver back plate, red knee-length skirt and silver greaves','c05':'the long tattered black cape and dark trousers','c06':'the light blue capelet, the long light blue dress, white tights and light blue boots',
'c07':'the dark scale armor, dark tunic with orange trim, black trousers and black armored boots','c08':'the white ankle-length dress with gold trim and white boots'}
def D(c,d):
    P=f'Keep this exact chibi character: same size, same head-to-body proportions, same outfit with the same coverage, same colors, clean outlines, flat cel shading, same flat light gray background. Full body, feet apart, both boots visible. One hand holds {ARMS[c]}, at the left side of the image. '
    if c=='c04': P=P.split('One hand holds')[0]+'The large tall silver kite shield with gold rim is strapped to the arm '+{'fl':'nearest the viewer, covering part of the body','left':'nearest the viewer, covering part of the body'}.get(d,'at the left side of the image, clearly visible beside the body')+'. The other hand is empty. '
    return P+{'fl':'Three-quarter view: the whole body, head and feet are turned toward the left side of the image.',
    'left':'Strict side profile view: the character faces the left edge of the image, whole body, face and feet seen exactly from the side.',
    'bl':f'Back three-quarter view: seen from behind, walking away toward the upper left. The back of the {HAIR[c]} and {BACK[c]} are visible, face not visible. The whole weapon is clearly visible at the left side, held in the hand.',
    'back':f'Rear view: seen directly from behind. The back of the {HAIR[c]} and {BACK[c]} are visible, face not visible. The hand sticks out at the left side and holds the weapon, the whole weapon clearly visible beside the body.'}[d]
if __name__=='__main__':
    t=time.time(); ds=sys.argv[3].split(',') if len(sys.argv)>3 else ['fl','left','bl','back']
    for c in sys.argv[1].split(','):
        b=Image.open(f'chars/{c}/front.png')
        for s in map(int,sys.argv[2].split(',')):
            for d in ds: run(gq([b],D(c,d),s))[0].save(f'chars/{c}/cand/{d}_{s}.png'); print(c,d,s,round(time.time()-t),flush=True)
