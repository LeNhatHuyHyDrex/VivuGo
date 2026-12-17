import sys
from PIL import Image
names=sys.argv[2:]; out=sys.argv[1]
ims=[Image.open(f"png/{n}.png") for n in names]
H=1500
ims=[im.resize((int(im.width*H/im.height),H)) for im in ims]
W=sum(i.width for i in ims)+20*(len(ims)-1)
m=Image.new("RGB",(W,H),"white"); x=0
for im in ims: m.paste(im,(x,0)); x+=im.width+20
m.save(out)
