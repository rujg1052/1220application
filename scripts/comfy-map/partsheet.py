import sys; from bake import *; from bake import _c; from PIL import ImageDraw
fs=sys.argv[1].split(','); I=Image.new('RGB',(1500,110*len(fs)),(100,120,140)); d=ImageDraw.Draw(I)
for r,f in enumerate(fs):
    try: part(f,0,20)()
    except Exception as e: print(f,e); continue
    for k,p in enumerate(_c[f]): i=Image.fromarray(dot(p,76)); I.paste(i,(5+k*140,r*110+22),i); d.text((5+k*140,r*110+4),f'{f} {k}',fill='white')
I.save('t.png')
