import sys; from PIL import Image
cid=sys.argv[1]; S=Image.open(f'chars/{cid}/sheet.png').convert('RGBA'); Z=2; rows=[0,1,2,3,4,7]
seqs=[('idle',[4]*5+[5]*3+[6]*6+[5]*3,1),('walk',[0]*2+[1]*2+[2]*2+[3]*2,1),('attack',[8,9,9,10,11]+[4]*9,1),('skill',[12]*2+[13]*2+[14]*3+[15]*2+[4]*7,1),('hit',[16]*3+[17]*2+[4]*9,1)]
fr=[]
for t in range(96):
    b=Image.new('RGBA',(96*len(seqs),96*len(rows)),(92,128,84,255))
    for y,r in enumerate(rows):
        for x,(n,q,_) in enumerate(seqs):
            k=q[t%len(q)]; b.alpha_composite(S.crop((k*96,r*96,k*96+96,r*96+96)),(x*96,y*96))
    fr.append(b.convert('RGB').resize((b.width*Z,b.height*Z),0))
pal=fr[2].quantize(200); fr=[f.quantize(palette=pal,dither=0) for f in fr]
fr[0].save(f'{cid}_preview.gif',save_all=True,append_images=fr[1:],duration=60,loop=0)
o=Image.open(f'../repo/art/heroes/{cid}.png').convert('RGBA'); c=Image.new('RGBA',(96*6,192),(92,128,84,255))
for i,(k,r) in enumerate([(4,0),(0,2),(9,2),(14,1),(1,4),(16,0)]): c.alpha_composite(o.crop((k*96,r*96,k*96+96,r*96+96)),(i*96,0)); c.alpha_composite(S.crop((k*96,r*96,k*96+96,r*96+96)),(i*96,96))
c.convert('RGB').resize((c.width*3,c.height*3),0).save(f'{cid}_before_after.png')
