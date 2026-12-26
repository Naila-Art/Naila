"""Alhambra Arabic master. From repo root:
recordings/meta-ads-v2/work/venv/bin/python scripts/meta-ad-v2.py [--proof]
Needs Pillow, freetype-py, uharfbuzz, opencv-python, numpy and Google Fonts
Amiri-Regular/Bold, ArefRuqaa-Regular (Aref), NotoKufiArabic variable (Kufi) in work.
"""
import importlib.util, json, subprocess, sys, math
from functools import lru_cache
from pathlib import Path
import re
import cv2, numpy as np, freetype, uharfbuzz as hb
from PIL import Image, ImageDraw, ImageFilter

spec = importlib.util.spec_from_file_location('compose',Path(__file__).with_name('meta-ad-compose.py'))
c = importlib.util.module_from_spec(spec)
spec.loader.exec_module(c)
cv2.setNumThreads(1)
out=c.ROOT/'recordings/meta-ads-v2'
work=out/'work'
src=c.ROOT/'recordings/meta-ads/work/alhambra-ar/frames'
conf=json.loads((c.ROOT/'scripts/meta-ads.json').read_text())
ad=next(a for a in conf['ads'] if a['id']=='alhambra')
info=c.template_info('alhambra')
fps=60
total=31
cream='#fbf4e6'
ink='#2a1d12'
seal='#8c583a'
gold='#c89b54'
regular='Amiri-Regular'
bold='Amiri-Bold'
windows=[
 (0,2.5,'بلمسة واحدة أبواب الدعوة بتتفتح'),
 (2.5,5.2,'أساميكم بتظهر مع المزيكا'),
 (5.2,8.7,'كل ضيف بيشوف دعوته باسمه'),
 (8.7,11.5,'تاريخ الفرح والساعة واسم القاعة'),
 (11.5,14.3,'العداد بيقول فاضل قد إيه على الفرح'),
 (14.3,16.9,'برنامج الليلة وميعاد كل فقرة'),
 (16.9,19.2,'وضحوا اللبس المناسب ومكان الركنة'),
 (19.2,21.6,'المعازيم يقدروا يبعتولكم تهنئة'),
 (21.6,24.6,'مكان القاعة على الخريطة بضغطة واحدة'),
]

@lru_cache(None)
def face(name):
    file=str(work/(name+'.ttf'))
    return freetype.Face(file), hb.Font(hb.Face(Path(file).read_bytes()))

def text(s,size,color=ink,name=regular):
    """Shape in design order, then rasterize the positioned glyphs at export scale."""
    font,h=face(name)
    font.set_pixel_sizes(0,size)
    h.scale=(size*64,size*64)
    buf=hb.Buffer()
    buf.add_str(s)
    buf.guess_segment_properties()
    if buf.direction=='rtl':
        # Single Arabic run with embedded numeric dates and times.
        s=re.sub(r'[٠-٩:]+',lambda m:m.group()[::-1],s)
        buf=hb.Buffer()
        buf.add_str(s)
        buf.guess_segment_properties()
    hb.shape(h,buf)
    mask=Image.new('L',(size*(len(s)+5),size*4))
    x=size
    for g,p in zip(buf.glyph_infos,buf.glyph_positions):
        font.load_glyph(g.codepoint,freetype.FT_LOAD_RENDER|freetype.FT_LOAD_NO_HINTING)
        slot=font.glyph
        b=slot.bitmap
        if b.width:
            tile=Image.frombytes('L',(b.width,b.rows),bytes(b.buffer))
            pos=(round(x+p.x_offset/64)+slot.bitmap_left,round(2*size-p.y_offset/64)-slot.bitmap_top)
            mask.paste(255,pos,tile)
        x+=p.x_advance/64
    mask=mask.crop(mask.getbbox())
    layer=Image.new('RGBA',mask.size,color)
    layer.putalpha(mask)
    return layer

def label(s,size=70,col=cream,font=bold,limit=930):
    a=text(s,size*2,col,font)
    k=min(.5,limit/a.width)
    a=a.resize((round(a.width*k),round(a.height*k)),Image.LANCZOS)
    pad=36
    b=Image.new('RGBA',(a.width+2*pad,a.height+2*pad))
    b.alpha_composite(a,(pad,pad))
    return b

def stamp(im,s,x,y,size,col=ink,font=regular,scale=4):
    a=text(s,round(size*scale),col,font)
    im.paste(a,(round(x*scale-a.width/2),round(y*scale-a.height/2)),a.getchannel('A'))

def captured(n):
    return Image.open(src/f'f{n:05}.jpg').convert('RGB')

# Source JPEGs are 390px wide despite capture.json reporting 1170.
# Join the stationary portions on blank paper, skipping the entire reply block.
def letter():
    paper=Image.new('RGB',(390,2507))
    y=0
    for n,lo,hi in [(421,160,820),(521,60,820),(601,345,736),(751,104,800)]:
        paper.paste(captured(n).crop((0,lo,390,hi)),(0,y))
        y+=hi-lo
    sheet=paper.resize((1560,y*4),Image.LANCZOS)
    d=ImageDraw.Draw(sheet)
    bg=paper.getpixel((10,500))
    def row(y0,y1,s,size,font=regular,col=ink,x=195,left=10,right=380,back=bg):
        d.rectangle((left*4,y0*4,right*4,y1*4),fill=back)
        stamp(sheet,s,x,(y0+y1)/2,size,col,font)
    row(144,193,'تشرفنا بحضورك يا أستاذ محمود',21)
    row(222,280,'أحمد',47,'Aref')
    row(289,318,'و',46,'Aref',seal)
    row(325,377,'سارة',47,'Aref')
    row(403,439,'السبت',15,'Kufi')
    row(445,520,'٣٠',77,regular,seal)
    row(528,564,'يناير ٢٠٢٧',23,bold)
    row(570,605,'الساعة ٧:٠٠ م',15,'Kufi')
    row(614,649,'قاعة الماسة',18)
    row(883,947,'باقي على الفرح',31,'Aref')
    for x,v,u in [(70,'48','ثانية'),(153,'43','دقيقة'),(237,'17','ساعة'),(320,'45','يوم')]:
        row(956,999,v,40,'Aref',ink,x,x-35,x+35)
        row(999,1020,u,13,'Kufi',ink,x,x-35,x+35)
    row(1170,1237,'برنامج الليلة',31,'Aref')
    for i,(tm,what) in enumerate([('٧:٠٠ م','كتب الكتاب'),('٨:٣٠ م','الزفة ودخول العروسين'),('٩:٣٠ م','العشاء'),('١١:٠٠ م','تقطيع التورتة')]):
        a=1236+47*i
        row(a,a+36,tm,19,bold,seal,294,260,370)
        row(a,a+36,what,18,regular,ink,161,40,233)
    row(1479,1543,'الدريس كود',31,'Aref')
    row(1549,1588,'سواريه',23,bold,seal)
    row(1610,1673,'معلومة تهمك',31,'Aref')
    row(1675,1729,'الحفل للكبار فقط. الباركينج متاح عند البوابة رقم ٢.',16)
    row(1842,1899,'ابعت تهنئة',31,'Aref')
    row(1915,1957,'ألف مبروك! مستنيين اليوم ده بفارغ الصبر',15,regular,ink,195,42,348)
    row(2030,2064,'إرسال',16,'Kufi',ink,195,136,255,paper.getpixel((116,2047)))
    row(2175,2234,'اللوكيشن',31,'Aref')
    row(2254,2290,'قاعة الماسة',24,bold)
    row(2296,2330,'القاهرة الجديدة',16)
    row(2365,2406,'افتح على الخريطة',16,'Kufi',ink,182,108,252,paper.getpixel((110,2391)))
    row(1036,1069,'أضف للتقويم',15,regular,seal,184,146,220)
    mask=np.full((2507,390),255,np.uint8)
    rgb=np.asarray(paper)
    for a,b in [(0,59),(2450,2507)]:
        mask[a:b]=np.clip((rgb[a:b,:,0].astype(float)-165)*3.4,0,255)
    sheet.putalpha(Image.fromarray(mask).resize(sheet.size,Image.BICUBIC))
    # Remove duplicated overlap and isolate the crown from the old sky lettering.
    top=sheet.crop((0,0,1560,660*4))
    # Trace the SVG crown from DoorsInvitation at supersampled resolution.
    def bezier(points):
        return [tuple(round(3.9*sum(math.comb(3,i)*u**i*(1-u)**(3-i)*p[i] for i in range(4))) for p in zip(*points)) for u in np.linspace(0,1,151)]
    half=bezier([(0,40),(96,38),(150,30),(178,12)])+bezier([(178,12),(189,3),(200,3),(200,3)])
    arc=[(x,y+68) for x,y in half]+[(1560-x,y+68) for x,y in reversed(half)]
    draw=ImageDraw.Draw(top)
    draw.rectangle((0,0,1560,340),fill=(0,0,0,0))
    draw.polygon(arc+[(1560,341),(0,341)],fill=bg)
    draw.line([(x,y+48) for x,y in arc if 54<x<1506],fill=gold,width=4)
    sheet.paste(top,(0,126*4))
    return sheet.crop((0,126*4,1560,2507*4))

sheet=letter()
sheet.resize((585,3760),Image.LANCZOS).save(work/'letter.png')
caps=[c.add_shadow(label(s)) for _,_,s in windows]
end=conf['endCard']['ar']
tag=Image.new('RGBA',(1000,265))
for i,s in enumerate(end['tagline'].splitlines()):
    c.put(tag,label(s,67,ink,regular),500,i*103,1)
card,items=c.end_card(end,dict(tag=tag,cta=label('صممي دعوتك دلوقتي',46),foot=label('naila.cc',34,'#6e5c4a',regular)))

# Place 60 camera samples per second independently of the 24 fps source movie.
c.CARD_W=690
c.CARD_H=round(690*844/390)
c.FRAMED=(195,365,c.CARD_W,c.CARD_H)
phone=c.Phone()
scene=c.Scenery(info['ambient'],info['accent'],total)
movie=cv2.VideoCapture(str(info['video']))
def crop(frame):
    w=round(frame.height*390/844)
    x=(frame.width-w)//2
    return frame.crop((x,0,x+w,frame.height)).resize((780,1688),Image.LANCZOS)
@lru_cache(3)
def source(i):
    if int(movie.get(cv2.CAP_PROP_POS_FRAMES))!=i:
        movie.set(cv2.CAP_PROP_POS_FRAMES,i)
    ok,frame=movie.read()
    assert ok
    return crop(Image.fromarray(cv2.cvtColor(frame,cv2.COLOR_BGR2RGB)))
sealed=captured(0).resize((780,1688),Image.LANCZOS)
courtyard=source(106)
named=courtyard.copy()
for y,txt,sz,col,font in [(185,'أحمد',43,cream,'Aref'),(231,'و',37,gold,'Aref'),(272,'سارة',43,cream,'Aref'),(321,'السبت ٣٠ يناير ٢٠٢٧',16,cream,regular)]:
    stamp(named,txt,195,y,sz,col,font,2)
bye=courtyard.copy()
stamp(bye,'بكل حب',195,580,24,cream,regular,2)
stamp(bye,'أحمد و سارة',195,642,48,cream,'Aref',2)
plate=sheet.resize((690,round(sheet.height*690/1560)),Image.LANCZOS)
base=named.resize((690,c.CARD_H),Image.LANCZOS)
last_second=None
def invitation(t):
    global last_second
    if t<.78:
        return sealed
    if t<3.1:
        f=min(106,(t-.78)*46)
        i=int(f)
        frame=Image.blend(source(i),source(i+1),f-i)
        if t<1.05: frame=Image.blend(sealed,frame,c.ease((t-.78)/.27))
        if t>2.44: frame=Image.blend(frame,named,c.ease((t-2.44)/.66))
        return frame
    if t<3.65: return named
    if t>=26.98: return bye
    # Integrate a constant speed between eased acceleration and deceleration.
    dt=t-3.65
    distance=144*(dt*dt/1.1 if dt<.55 else dt-.275)
    if dt>22: distance-=144*(dt-22)**2/2.72
    top=round((844-distance)*690/390)
    bg=base.copy() if t<18 else bye.resize(base.size,Image.LANCZOS)
    if 9<t<17 and last_second!=int(t):
        last_second=int(t)
        patch=Image.new('RGB',(280,172),sheet.getpixel((0,2100))[:3])
        stamp(patch,str(60-int(t)),35,21,40,ink,'Aref')
        plate.paste(patch.resize((124,76),Image.LANCZOS),(62,1468))
    bg.paste(plate,(0,top),plate)
    return bg

def render(t):
    et=t-26.8
    if et<.8:
        canvas=scene.frame(t)
        p=c.ease((t-.7)/1.85)*(1-c.ease((t-3.2)/1.8)) + c.ease((t-24.55)/2.2)
        rect=c.FRAMED
        if t<.7:
            scale=.96+.04*c.ease(t/.7)
            rect=(540-345*scale,365+746*(1-scale),690*scale,c.CARD_H*scale)
        if t>20:
            full=(0,-202,1080,c.FULL_H)
        else:
            full=(70,269,940,2034)
            p*=.68
        x,y,w,h=phone.draw(canvas,invitation(t),p,full,rect,lambda v:v)
        if .7<t<1.45:c.ripple(canvas,x+w/2,y+h*.426,(t-.7)/.75,w/620)
        for layer,(a,b,_) in zip(caps,windows):
            alpha,rise=c.fade_window(t,a,b-.22,.24,.22)
            if a==0 and t<.24: alpha,rise=1,0
            c.put_in_zone(canvas,layer,148,290,alpha,rise)
        if et>=0:canvas=Image.blend(canvas,card,c.ease(et/.8))
    else:canvas=card.copy()
    if et>=0:
        for layer,top,delay in items:
            alpha=c.ease((et-delay)/.9)
            c.put(canvas,layer,540,top,alpha,(1-alpha)*26)
    return canvas.convert('RGB')

if '--proof' in sys.argv:
    proof=Image.new('RGB',(6*243,432*4))
    for i,t in enumerate([0,1.75,2.4,3.1,4.7,6,7.5,9,10.4,11.8,13,14.7,15.8,17.4,18.8,20,21.3,22.5,23.8,24.9,25.4,25.6,26.7,30]):
        proof.paste(render(t).resize((243,432),Image.LANCZOS),(i%6*243,i//6*432))
    proof.save(work/'proof.jpg',quality=95)
    sys.exit()

# One capped encoder. Keep just the public-domain music, with no second audio source.
track=c.ROOT/'public/music'/(ad['music']+'.m4a')
cmd=['ffmpeg','-v','error','-y','-filter_threads','1','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r',str(fps),'-i','-',
     '-ss',str(ad['musicStart']),'-i',str(track),'-t',str(total),
     '-vf','scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p',
     '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
     '-c:v','libx264','-profile:v','high','-preset','slow','-crf','16','-threads','3','-g','120',
     '-af','atrim=duration=31,afade=t=in:d=0.8,afade=t=out:st=28:d=3,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000',
     '-c:a','aac','-b:a','192k','-movflags','+faststart',str(out/'alhambra-ar.mp4')]
with subprocess.Popen(cmd,stdin=subprocess.PIPE) as enc:
    for n in range(total*fps):
        enc.stdin.write(render(n/fps).tobytes())
        if n%300==0: print(n,flush=True)
    enc.stdin.close()
    if enc.wait(): raise RuntimeError('encode failed')
