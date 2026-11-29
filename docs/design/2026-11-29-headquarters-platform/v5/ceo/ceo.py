# The CEO as a LifeFlow pixel character (32x32 bust, ink outline like the skylings), drawn in code from the owner's photos.
# Run: python3 ceo.py  -> ceo.json (the grid), ceo-16x.png, ceo.svg, ceo-preview.png
import json, math
from PIL import Image, ImageDraw
W=H=32
C={'k':'#262320','w':'#ffffff','s':'#e6edf7','S':'#a9b9d3','t':'#59606f',
   'p':'#f6c9b4','P':'#e2a58f','q':'#cf9a86',  # skin, shade, stubble
   'h':'#3a2820','H':'#24180f','j':'#5e4232',  # hair
   'b':'#8fb9ee','B':'#4f77b8','N':'#1b2c4c','n':'#2b4470',
   'u':'#d9857a','l':'#fbf6ea','L':'#e2d6bd','o':'#f9a63a','O':'#c97a33','y':'#ffdc6e'}
g=[[None]*W for _ in range(H)]
def put(x,y,c):
    if 0<=x<W and 0<=y<H: g[y][x]=c
def rect(x0,x1,y0,y1,c):
    for y in range(y0,y1+1):
        for x in range(x0,x1+1): put(x,y,c)
def disc(cx,cy,r,c,ymax=99):
    for y in range(H):
        for x in range(W):
            if (x+.5-cx)**2+(y+.5-cy)**2<=r*r and y<=ymax: put(x,y,c)
# jacket (varsity): cream sleeves, navy body, open over a white tee
for y in range(25,32):
    w = 8 + min(y-25,3)*2 + (1 if y>=28 else 0)
    rect(16-w,15+w,y,y,'n')
rect(1,7,28,31,'l'); rect(24,30,28,31,'l')
rect(2,5,27,27,'l'); rect(26,29,27,27,'l')
rect(6,7,29,31,'L'); rect(24,24,29,31,'L'); rect(25,29,28,28,'L')
for y in range(27,32): put(22,y,'N'); put(23,y,'N')
# neck (short)
rect(13,18,23,25,'P'); rect(14,17,23,24,'p')
# ribbed collar with the sun stripe
rect(9,12,25,25,'N'); rect(19,22,25,25,'N')
rect(8,12,26,26,'o'); rect(19,23,26,26,'o')
# white tee in the opening
for y in range(26,32): rect(13,18,y,y,'w')
rect(17,18,27,31,'s')
for y in range(26,32): put(12,y,'O'); put(19,y,'O')
# silver chain with a little sun
for x,y in [(13,26),(14,27),(14,28),(15,29),(16,29),(17,28),(17,27),(18,26)]: put(x,y,'S')
put(15,30,'y'); put(16,30,'o')
# chest patch: tiny pixel sun
put(21,29,'y'); put(22,29,'y'); put(21,30,'o'); put(22,30,'o')
# face: wide and round
for y in range(6,25):
    for x in range(W):
        dx=(x+.5-16)/8.7; dy=(y+.5-16.2)/8.3
        if dx*dx+dy*dy<=1: put(x,y,'p')
rect(6,7,15,18,'p'); rect(24,25,15,18,'p'); put(6,16,'P'); put(25,16,'P'); put(6,17,'P'); put(25,17,'P')
for y in range(11,24):
    if g[y][23]=='p': put(23,y,'P')
# stubble along the jaw and chin
for x,y in [(9,20),(10,21),(11,22),(12,23),(13,23),(14,24),(17,24),(18,23),(19,23),(20,22),(21,21),(22,20),(15,24),(16,24),(12,22),(19,22)]:
    if g[y][x] in ('p','P'): put(x,y,'q')
# hair: a wide curly mop with a messy fringe (not tall)
for cx,cy,r in [(9,8.5,4.0),(13.5,6.2,4.4),(18.5,6.0,4.4),(23,8.5,4.0),(6.8,11.2,3.0),(25.2,11.2,3.0),(11.5,9.5,4.0),(20.5,9.5,4.0),(16,8.2,4.6)]:
    disc(cx,cy,r,'h',ymax=12)
for x,y in [(6,13),(7,14),(5,13),(25,13),(26,13),(24,14),(8,13),(23,13)]: put(x,y,'h')
# fringe curl tips falling over the forehead
for x,y in [(9,13),(10,13),(12,13),(13,14),(15,13),(16,13),(18,14),(19,13),(21,13),(22,13)]: put(x,y,'h')
for x,y in [(10,4),(13,3),(14,2),(17,2),(19,3),(22,5),(12,6),(16,5),(20,6),(8,8),(24,8),(14,9),(18,9),(6,11),(26,11)]: put(x,y,'j')
for x,y in [(11,9),(15,11),(19,10),(22,11),(9,11),(24,11),(13,12),(17,12),(20,12),(16,7),(21,8),(11,6),(7,12),(25,12)]: put(x,y,'H')
# a messy top: gaps between curls and a few flyaways
for x,y in [(11,2),(12,2),(15,2),(16,2),(20,2),(21,3),(9,4),(23,4)]: put(x,y,None)
for x,y in [(13,1),(14,1),(18,1),(19,2),(24,5)]: put(x,y,'h')
# brows
rect(10,13,15,15,'H'); rect(18,21,15,15,'H')
# browline glasses: black tops, thin silver rims
rect(9,14,16,16,'k'); rect(17,22,16,16,'k'); rect(15,16,16,16,'S')
for y in (17,18): put(9,y,'S'); put(14,y,'S'); put(17,y,'S'); put(22,y,'S')
rect(10,13,19,19,'S'); rect(18,21,19,19,'S')
# eyes (blue) and a lens glint
put(11,18,'w'); put(12,18,'B'); put(12,17,'N'); put(11,17,'b')
put(19,18,'B'); put(20,18,'w'); put(19,17,'N'); put(20,17,'b')
put(13,17,'s'); put(21,17,'s')
# nose and a confident half smile
put(16,19,'P'); put(15,20,'P'); put(16,20,'P')
rect(14,17,22,22,'u'); put(17,22,'P'); put(13,22,'P')
# ink outline on every edge that meets empty space (the bottom is cropped, no ink)
out=[row[:] for row in g]
for y in range(H):
    for x in range(W):
        if g[y][x] is None: continue
        for dx,dy in ((1,0),(-1,0),(0,1),(0,-1)):
            nx,ny=x+dx,y+dy
            if ny>=H: continue
            if nx<0 or nx>=W or ny<0 or g[ny][nx] is None:
                out[y][x]='k'; break
g=out
json.dump({'w':W,'h':H,'palette':C,'rows':[''.join(c or '.' for c in r) for r in g]},open('ceo.json','w'),indent=1)
# png 16x, svg, and a preview on the night sky
im=Image.new('RGBA',(W*16,H*16),(0,0,0,0)); d=ImageDraw.Draw(im)
svg=[]
for y in range(H):
    for x in range(W):
        c=g[y][x]
        if c: d.rectangle([x*16,y*16,x*16+15,y*16+15],fill=C[c]); svg.append(f'<rect x="{x}" y="{y}" width="1" height="1" fill="{C[c]}"/>')
im.save('ceo-16x.png')
open('ceo.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" shape-rendering="crispEdges">{"".join(svg)}</svg>')
bg=Image.new('RGB',(1200,640),'#152643'); bd=ImageDraw.Draw(bg)
for i in range(640):
    t=i/640; r=int(0x10+(0x2a-0x10)*t); gg=int(0x20+(0x44-0x20)*t); b=int(0x3c+(0x70-0x3c)*t); bd.line([(0,i),(1200,i)],fill=(r,gg,b))
for sx,sy in [(80,60),(300,120),(520,40),(900,90),(1100,160),(700,200),(200,300),(1000,380)]: bd.rectangle([sx,sy,sx+3,sy+3],fill='#ffffff')
big=im.resize((W*18,H*18),Image.NEAREST); bg.paste(big,(40,64),big)
day=Image.new('RGB',(560,560),'#3a7fd6'); dd=ImageDraw.Draw(day)
for i in range(560):
    t=i/560; dd.line([(0,i),(560,i)],fill=(int(0x2f+(0xc8-0x2f)*t),int(0x77+(0xe3-0x77)*t),int(0xd0+(0xf8-0xd0)*t)))
sm=im.resize((W*16,H*16),Image.NEAREST); day.paste(sm,(24,24),sm)
bg.paste(day,(620,40))
bg.save('ceo-preview.png')
print('ok')
