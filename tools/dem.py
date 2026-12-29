import requests, numpy as np, math, io, pathlib, json, datetime as dt, threading, time
from PIL import Image
from concurrent.futures import ThreadPoolExecutor, as_completed

z=10
n=2**z * 256
west,south,east,north=119.15,21.7,122.25,25.45
def project(lon,lat):
    return (lon+180)/360*n, (1-math.asinh(math.tan(math.radians(lat)))/math.pi)*n/2
def unproject(x,y):
    return x/n*360-180, math.degrees(math.atan(math.sinh(math.pi*(1-2*y/n))))
x0,y0=map(math.floor,project(west,north))
x1,y1=map(math.ceil,project(east,south))
print(f'Grid: {(x0,y0,x1,y1)}; shape={y1-y0},{x1-x0}',flush=True)
arr=np.full((y1-y0,x1-x0),np.nan,dtype=np.float32)
local=threading.local()
def gettile(x,y):
    if not hasattr(local,'session'):
        local.session = requests.Session()
    url=f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
    for i in range(4):
        try:
            resp = local.session.get(url,timeout=20)
            resp.raise_for_status()
            rgb=np.asarray(Image.open(io.BytesIO(resp.content)),dtype=np.float32)
            assert rgb.shape[:2]==(256,256)
            a=rgb[:,:,0]*256+rgb[:,:,1]+rgb[:,:,2]/256-32768
            xs=max(x0,x*256)
            xe=min(x1,(x+1)*256)
            ys=max(y0,y*256)
            ye=min(y1,(y+1)*256)
            arr[ys-y0:ye-y0,xs-x0:xe-x0]=a[ys-y*256:ye-y*256,xs-x*256:xe-x*256]
            return url,resp.headers.get("x-amz-meta-x-imagery-sources","")
        except Exception as exc:
            if i==3: raise
            time.sleep(1.5**i)
tiles=[(x,y) for x in range(x0//256,(x1-1)//256+1) for y in range(y0//256,(y1-1)//256+1)]
meta={}
with ThreadPoolExecutor(max_workers=8) as pool:
    jobs=[pool.submit(gettile,x,y) for x,y in tiles]
    for i,job in enumerate(as_completed(jobs)):
        url,source=job.result()
        meta[url]=source
        if (i+1)%20==0: print(f'{i+1}/{len(tiles)}',flush=True)
assert np.isfinite(arr).all()
sources=sorted(set(tile.split('/')[0] for line in meta.values() for tile in line.split(', ')))
print(f'Sources {sources} min {arr.min()} max {arr.max()}')
pathlib.Path('sources.json').write_text(json.dumps(meta,indent=2))
arr=np.maximum(arr,0)
np.save('dem.npy',arr)
lon_left,lat_top=unproject(x0,y0)
lon_right,lat_bottom=unproject(x1,y1)
R=6378137
res=math.tau*R/n
geo=dict(shape=list(arr.shape),dtype='float32',crs='EPSG:3857',units='m',north_up=True,ocean=0,grid='pixel_is_area',zoom=z,worldPixels=n,x0=x0,y0=y0,x1=x1,y1=y1,west=lon_left,east=lon_right,south=lat_bottom,north=lat_top,affine=[res,0,(x0-n/2)*res,0,-res,(n/2-y0)*res],sources=sources,accessed=dt.date.today().isoformat(),data='https://registry.opendata.aws/terrain-tiles/',attribution='https://github.com/tilezen/joerd/blob/master/docs/attribution.md')
pathlib.Path('dem.json').write_text(json.dumps(geo,indent=2))
print(json.dumps(geo,indent=2))
for name,lon,lat in [('玉山',120.957,23.47),('澎湖',119.58,23.57),('小琉球',120.37,22.34),('蘭嶼',121.55,22.05),('綠島',121.49,22.66),('台北',121.51,25.05),('太平洋',122.2,23)]:
    col,row=project(lon,lat)
    print(name,arr[int(row)-y0,int(col)-x0])
