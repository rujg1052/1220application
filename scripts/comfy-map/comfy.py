"""ComfyUI(로컬) 호출 도구. 모델은 전부 Apache 2.0 (Qwen-Image-Edit-2511, Wan 2.2 I2V)."""
import json, io, time, uuid, urllib.request, urllib.parse
from PIL import Image

URL = 'http://127.0.0.1:8000'
QWEN = 'qwen-image-edit-2511-Q4_K_S.gguf'
LIGHT = 'Qwen-Image-Edit-2511-Lightning-4steps-V1.0-bf16.safetensors'
ANGLES = 'qwen-image-edit-2511-multiple-angles-lora.safetensors'


def _post(path, obj):
    r = urllib.request.Request(URL + path, json.dumps(obj).encode(), {'Content-Type': 'application/json'})
    try:
        return json.load(urllib.request.urlopen(r, timeout=60))
    except urllib.error.HTTPError as e:
        raise RuntimeError(e.read().decode('utf8', 'replace')[:3000])


def upload(img):
    """PIL 그림을 입력 폴더의 sd_gen 하위에 올리고 이름을 돌려줌"""
    b = io.BytesIO(); img.convert('RGB').save(b, 'PNG')
    name, bd = f'sd_{uuid.uuid4().hex[:12]}.png', uuid.uuid4().hex
    body = (f'--{bd}\r\nContent-Disposition: form-data; name="subfolder"\r\n\r\nsd_gen\r\n'
            f'--{bd}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\n'
            f'Content-Type: image/png\r\n\r\n').encode() + b.getvalue() + f'\r\n--{bd}--\r\n'.encode()
    r = urllib.request.Request(URL + '/upload/image', body, {'Content-Type': f'multipart/form-data; boundary={bd}'})
    d = json.load(urllib.request.urlopen(r, timeout=60))
    return f"{d['subfolder']}/{d['name']}"


def submit(graph):
    return _post('/prompt', {'prompt': graph, 'client_id': 'sd-sheet'})['prompt_id']


def result(pid, timeout=1500):
    """끝날 때까지 기다렸다가 PreviewImage/SaveImage 결과를 PIL 목록으로"""
    t = time.time()
    while time.time() - t < timeout:
        h = json.load(urllib.request.urlopen(f'{URL}/history/{pid}', timeout=30))
        if pid in h:
            st = h[pid]['status']
            if st.get('status_str') == 'error':
                raise RuntimeError(json.dumps(st['messages'][-1], ensure_ascii=False)[:2500])
            out = []
            for n in h[pid]['outputs'].values():
                for i in n.get('images', []):
                    q = urllib.parse.urlencode({k: i[k] for k in ('filename', 'subfolder', 'type')})
                    out.append(Image.open(io.BytesIO(urllib.request.urlopen(f'{URL}/view?{q}', timeout=60).read())).convert('RGB'))
            return out
        time.sleep(0.7)
    raise TimeoutError(pid)


def edit_graph(images, prompt, seed=1, w=1024, h=1024, angles=0.0, steps=4, batch=1):
    g = {
        'u': {'class_type': 'UnetLoaderGGUF', 'inputs': {'unet_name': QWEN}},
        'l': {'class_type': 'LoraLoaderModelOnly', 'inputs': {'model': ['u', 0], 'lora_name': LIGHT, 'strength_model': 1.0}},
        'c': {'class_type': 'CLIPLoader', 'inputs': {'clip_name': 'qwen_2.5_vl_7b_fp8_scaled.safetensors', 'type': 'qwen_image', 'device': 'default'}},
        'v': {'class_type': 'VAELoader', 'inputs': {'vae_name': 'qwen_image_vae.safetensors'}},
    }
    m = ['l', 0]
    if angles:
        g['a'] = {'class_type': 'LoraLoaderModelOnly', 'inputs': {'model': m, 'lora_name': ANGLES, 'strength_model': angles}}
        m = ['a', 0]
    g['s'] = {'class_type': 'ModelSamplingAuraFlow', 'inputs': {'model': m, 'shift': 3.1}}
    g['n'] = {'class_type': 'CFGNorm', 'inputs': {'model': ['s', 0], 'strength': 1.0}}
    enc = {'clip': ['c', 0], 'vae': ['v', 0], 'prompt': prompt}
    for k, im in enumerate(images):
        g[f'i{k}'] = {'class_type': 'LoadImage', 'inputs': {'image': im}}
        enc[f'image{k+1}'] = [f'i{k}', 0]
    g['p'] = {'class_type': 'TextEncodeQwenImageEditPlus', 'inputs': enc}
    g['pr'] = {'class_type': 'FluxKontextMultiReferenceLatentMethod', 'inputs': {'conditioning': ['p', 0], 'reference_latents_method': 'index_timestep_zero'}}
    g['z'] = {'class_type': 'ConditioningZeroOut', 'inputs': {'conditioning': ['pr', 0]}}
    g['e'] = {'class_type': 'EmptySD3LatentImage', 'inputs': {'width': w, 'height': h, 'batch_size': batch}}
    g['k'] = {'class_type': 'KSampler', 'inputs': {'model': ['n', 0], 'positive': ['pr', 0], 'negative': ['z', 0], 'latent_image': ['e', 0],
              'seed': seed, 'steps': steps, 'cfg': 1.0, 'sampler_name': 'euler', 'scheduler': 'simple', 'denoise': 1.0}}
    g['d'] = {'class_type': 'VAEDecode', 'inputs': {'samples': ['k', 0], 'vae': ['v', 0]}}
    g['o'] = {'class_type': 'PreviewImage', 'inputs': {'images': ['d', 0]}}
    return g


def i2v_graph(image, prompt, negative, seed=1, w=640, h=640, length=33, last=None, steps=4):
    """Wan 2.2 I2V 14B (Q4) + lightx2v 4스텝. last를 주면 처음·끝 그림을 고정"""
    g = {
        'c': {'class_type': 'CLIPLoader', 'inputs': {'clip_name': 'umt5_xxl_fp8_e4m3fn_scaled.safetensors', 'type': 'wan', 'device': 'default'}},
        'v': {'class_type': 'VAELoader', 'inputs': {'vae_name': 'wan_2.1_vae.safetensors'}},
        'p': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['c', 0], 'text': prompt}},
        'q': {'class_type': 'CLIPTextEncode', 'inputs': {'clip': ['c', 0], 'text': negative}},
        'i': {'class_type': 'LoadImage', 'inputs': {'image': image}},
    }
    for t in ('high', 'low'):
        g['u' + t] = {'class_type': 'UNETLoader', 'inputs': {'unet_name': f'wan2.2_i2v_{t}_noise_14B_fp8_scaled.safetensors', 'weight_dtype': 'default'}}
        g['l' + t] = {'class_type': 'LoraLoaderModelOnly', 'inputs': {'model': ['u' + t, 0], 'strength_model': 1.0,
                      'lora_name': f'wan2.2_i2v_lightx2v_4steps_lora_v1_{t}_noise.safetensors'}}
        g['s' + t] = {'class_type': 'ModelSamplingSD3', 'inputs': {'model': ['l' + t, 0], 'shift': 5.0}}
    inp = {'positive': ['p', 0], 'negative': ['q', 0], 'vae': ['v', 0], 'width': w, 'height': h, 'length': length, 'batch_size': 1, 'start_image': ['i', 0]}
    if last:
        g['j'] = {'class_type': 'LoadImage', 'inputs': {'image': last}}
        g['w'] = {'class_type': 'WanFirstLastFrameToVideo', 'inputs': {**inp, 'end_image': ['j', 0]}}
    else:
        g['w'] = {'class_type': 'WanImageToVideo', 'inputs': inp}
    half = steps // 2
    base = {'positive': ['w', 0], 'negative': ['w', 1], 'noise_seed': seed, 'steps': steps, 'cfg': 1.0, 'sampler_name': 'euler', 'scheduler': 'simple'}
    g['k1'] = {'class_type': 'KSamplerAdvanced', 'inputs': {**base, 'model': ['shigh', 0], 'latent_image': ['w', 2], 'add_noise': 'enable',
               'start_at_step': 0, 'end_at_step': half, 'return_with_leftover_noise': 'enable'}}
    g['k2'] = {'class_type': 'KSamplerAdvanced', 'inputs': {**base, 'model': ['slow', 0], 'latent_image': ['k1', 0], 'add_noise': 'disable',
               'start_at_step': half, 'end_at_step': 10000, 'return_with_leftover_noise': 'disable'}}
    g['d'] = {'class_type': 'VAEDecode', 'inputs': {'samples': ['k2', 0], 'vae': ['v', 0]}}
    g['o'] = {'class_type': 'PreviewImage', 'inputs': {'images': ['d', 0]}}
    return g


def sheet(imgs, cols, cell=360, bg=(70, 80, 90)):
    rows = -(-len(imgs) // cols)
    s = Image.new('RGB', (cols * cell, rows * cell), bg)
    for k, i in enumerate(imgs):
        i = i.copy(); i.thumbnail((cell, cell)); s.paste(i, (k % cols * cell, k // cols * cell))
    return s

import ctypes
def commit_free_gb():
    class M(ctypes.Structure): _fields_=[('n',ctypes.c_ulong),('load',ctypes.c_ulong)]+[(k,ctypes.c_ulonglong) for k in ('tp','ap','tc','ac','tv','av','ax')]
    m=M(); m.n=ctypes.sizeof(M); ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)); return m.ac/2**30
def free():
    """모델을 내려 다른 프로그램(게임 등)이 쓸 메모리를 돌려줌"""
    r=urllib.request.Request(URL+'/free',json.dumps({'unload_models':True,'free_memory':True}).encode(),{'Content-Type':'application/json'}); urllib.request.urlopen(r,timeout=60).read(); time.sleep(4)
def run(graph, timeout=900):
    """한 번에 하나씩. 메모리가 빠듯하면 비우고, 실패하면 비운 뒤 한 번 더"""
    if commit_free_gb()<3: free()
    try: return result(submit(graph),timeout)
    except RuntimeError as e:
        print('retry:',str(e)[:160],flush=True); free(); return result(submit(graph),timeout)
