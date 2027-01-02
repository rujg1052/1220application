"""python gen.py <job.json|이름…> : 맵·UI 원화를 한 장씩 순서대로. 이미 있는 파일은 건너뜀"""
import sys,os,time
from comfy import *
from jobs import JOBS
def zimg(prompt,seed=1,w=1024,h=1024,steps=8):
    return {'u':{'class_type':'UNETLoader','inputs':{'unet_name':'z_image_turbo_bf16.safetensors','weight_dtype':'fp8_e4m3fn'}},
     'c':{'class_type':'CLIPLoader','inputs':{'clip_name':'qwen_3_4b.safetensors','type':'lumina2','device':'default'}},
     'v':{'class_type':'VAELoader','inputs':{'vae_name':'ae.safetensors'}},
     's':{'class_type':'ModelSamplingAuraFlow','inputs':{'model':['u',0],'shift':3.0}},
     'p':{'class_type':'CLIPTextEncode','inputs':{'clip':['c',0],'text':prompt}},
     'z':{'class_type':'ConditioningZeroOut','inputs':{'conditioning':['p',0]}},
     'e':{'class_type':'EmptySD3LatentImage','inputs':{'width':w,'height':h,'batch_size':1}},
     'k':{'class_type':'KSampler','inputs':{'model':['s',0],'positive':['p',0],'negative':['z',0],'latent_image':['e',0],'seed':seed,'steps':steps,'cfg':1.0,'sampler_name':'res_multistep','scheduler':'simple','denoise':1.0}},
     'd':{'class_type':'VAEDecode','inputs':{'samples':['k',0],'vae':['v',0]}},
     'o':{'class_type':'PreviewImage','inputs':{'images':['d',0]}}}
def qedit(imgs,prompt,seed=1,w=1024,h=1024):
    g=edit_graph([upload(i) for i in imgs],prompt,seed=seed,w=w,h=h); g['u']['inputs']['unet_name']='Qwen-Image-Edit-2509-Q4_K_S.gguf'; g['pr']['inputs']['reference_latents_method']='index'; return g
if __name__=='__main__':
    t=time.time(); pats=sys.argv[1].split(','); seeds=[int(x) for x in (sys.argv[2] if len(sys.argv)>2 else '1').split(',')]
    for n,j in JOBS.items():
        if not any(n==p or (p.endswith('*') and n.startswith(p[:-1])) for p in pats): continue
        for s in seeds:
            f=f'raw/{n}_{s}.png'
            if os.path.exists(f): continue
            g=qedit([i() for i in j['imgs']],j['p'],s,*j.get('size',(1024,1024))) if 'imgs' in j else zimg(j['p'],s,*j.get('size',(1024,1024)))
            try: run(g)[0].save(f); print(n,s,round(time.time()-t),round(commit_free_gb(),1),flush=True)
            except Exception as e: print('FAIL',n,s,str(e)[:300],flush=True)
