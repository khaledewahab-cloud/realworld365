import numpy as np
from PIL import Image, ImageDraw, ImageFont
fs=["orig","v1_high","v2_s50","v3_s25","v5_s15","v4_draco"]
for v in ["front","close"]:
    a=np.asarray(Image.open(f"shot_{v}_orig.png").convert("RGB")).astype(float)
    for f in fs[1:]:
        b=np.asarray(Image.open(f"shot_{v}_{f}.png").convert("RGB")).astype(float)
        mse=((a-b)**2).mean(); psnr=10*np.log10(255**2/mse) if mse>0 else 99
        print(v,f,"PSNR=%.1f dB"%psnr, "pixels>20 diff=%.2f%%"%(100*(np.abs(a-b).max(2)>20).mean()))
