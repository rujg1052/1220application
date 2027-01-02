"""python front.py c02 1,2 : 루 정면(비율·그림체 기준) + 각자 스탠딩(의상 기준) → 정면 원화 후보 chars/<id>/cand/. 저장소 옆 작업 폴더에서 실행"""
import sys,time,os
from comfy import *; from people import *
def gq(imgs,prompt,seed):
    g=edit_graph([upload(i) for i in imgs],prompt,seed=seed); g['u']['inputs']['unet_name']='Qwen-Image-Edit-2509-Q4_K_S.gguf'
    g['pr']['inputs']['reference_latents_method']='index'; return g
def stand(c):
    s=Image.open(f'../repo/art/standing_src/{SRC[c]}/neutral.png').convert('RGBA'); s.thumbnail((1000,1000)); W=Image.new('RGB',(1024,1024),(222,222,222)); W.paste(s,((1024-s.width)//2,12),s); return W
def P(c): return ('Image 1 shows the art style and body proportions: a 2.5-head chibi game character with clean dark outlines and flat cel shading. Image 2 is the official costume design of a different character. '
 'Draw the character of image 2 as a chibi in exactly the style, size and 2.5-head proportions of image 1. Do not use the hair, armor, cape or sword of image 1. '
 f'Keep the full costume of image 2 exactly, same coverage: {LOOK[c]}. Strict front view, symmetrical stance, body and face pointing straight at the viewer, feet apart. '
 f'The hand at the left side of the image holds {ARMS[c]}, beside the body, not covering the body or face. The whole weapon is inside the image. Large open eyes, calm face, mouth closed. Full body, flat light gray background, no shadow.')
if __name__=='__main__':
    t=time.time(); lu=Image.open('chars/c01/front.png')
    for c in sys.argv[1].split(','):
        os.makedirs(f'chars/{c}/cand',exist_ok=True); o=[]
        for s in map(int,sys.argv[2].split(',')):
            o.append(run(gq([lu,stand(c)],P(c),s))[0]); o[-1].save(f'chars/{c}/cand/front_{s}.png'); print(c,s,round(time.time()-t),round(commit_free_gb(),1),flush=True)
