"""Prepare the optional local street overview from Geofabrik Taiwan (OSM, ODbL).
Requires Python 3.10+ and shapely 2. Example in README. No public map tiles used.
"""
from collections import defaultdict
import json
import math
from pathlib import Path
import sqlite3
import sys
import shapely as shp

GRID = 4                   # quarter-degree chunks for on-demand loading
SCALE = 20000              # a little over 5 m between coordinate values
PRECISION = .000075
BOUNDS = (119.96, 21.87, 122.03, 25.34)
# Coordinates are signed deltas using printable 5-bit groups (ASCII 63..126).
def varint(n):
    n = (n << 1) ^ (n >> 31)
    while n >= 32:
        yield chr((n & 31) + 95)
        n >>= 5
    yield chr(n+63)


def geometry(blob):
    extra = (0, 32, 48, 48, 64)[(blob[3] >> 1) & 7]
    return shp.from_wkb(blob[8+extra:])


def encode(coords, i, j):
    last_x, last_y = i*SCALE//GRID, j*SCALE//GRID
    out = []
    for lon, lat in coords:
        x, y = round(lon*SCALE), round(lat*SCALE)
        if out and x == last_x and y == last_y:
            continue
        out.extend(varint(x-last_x))
        out.extend(varint(y-last_y))
        last_x, last_y = x, y
    return ''.join(out)


def chunks(g):
    x0, y0, x1, y1 = g.bounds
    for i in range(math.floor(x0*GRID), math.floor(x1*GRID)+1):
        for j in range(math.floor(y0*GRID), math.floor(y1*GRID)+1):
            if (i+1)/GRID < BOUNDS[0] or i/GRID > BOUNDS[2] or (j+1)/GRID < BOUNDS[1] or j/GRID > BOUNDS[3]:
                continue
            if i <= x0*GRID and x1*GRID <= i+1 and j <= y0*GRID and y1*GRID <= j+1:
                yield i, j, g
            else:
                clip = shp.clip_by_rect(g, i/GRID, j/GRID, (i+1)/GRID, (j+1)/GRID)
                if not clip.is_empty:
                    yield i, j, clip


def pieces(g):
    if hasattr(g,'geoms'):
        for part in g.geoms:
            yield from pieces(part)
    elif g.geom_type in ('LineString','Polygon'):
        yield g


def build(database, directory):
    db = sqlite3.connect(database.resolve().as_uri()+'?mode=ro', uri=True)
    tiles = defaultdict(lambda: defaultdict(list))
    def rows(table, where):
        sql = f'SELECT geom, fclass, name FROM gis_osm_{table}_free WHERE '+where
        for blob, kind, name in db.execute(sql):
            if blob is not None:
                yield geometry(blob), kind, (name or '').replace('臺','台').strip()

    def draw(key, g, name=''):
        for i, j, chunk in chunks(g):
            for piece in pieces(chunk):
                pts = piece.exterior.coords if piece.geom_type == 'Polygon' else piece.coords
                line = encode(pts, i, j)
                tiles[i,j][key].append(line)
                if name and piece.length > .0045 and len(name) <= 10:
                    mid = piece.interpolate(.5, normalized=True)
                    a, b = piece.interpolate(.42, normalized=True),piece.interpolate(.58, normalized=True)
                    angle = round(math.degrees(math.atan2((a.y-b.y)*1.09, b.x-a.x)))
                    label = [round(mid.x*SCALE),round(mid.y*SCALE),name,angle,round(piece.length*SCALE)]
                    tiles[i,j]['labels'].append(label)

    # Some city boundaries are omitted at level 4. Use all town polygons for a
    # continuous generalized coastline, omitting islands outside the trip area.
    towns = [g for g,_,_ in rows('adminareas_a',"fclass IN ('admin_level7','admin_level8')") if g.intersects(shp.box(*BOUNDS))]
    coast = shp.union_all(towns)
    # The Dec 2026 extract omits Cijin's district polygon. Its 12 village
    # polygons are available and cover the missing part of Kaohsiung.
    shp.prepare(coast)
    missing = [g for g,_,_ in rows('adminareas_a',"fclass='admin_level9'")
               if 120.23 < g.centroid.x < 120.36 and 22.5 < g.centroid.y < 22.63
               and not coast.contains(g.representative_point())]
    coast = shp.union_all([coast,*missing])
    assert coast.contains(shp.Point(120.26824,22.61266))
    for p in pieces(coast):
        if p.area > .0001:
            draw('land',p.simplify(.000065))
    print('coast',len(towns),round(coast.area,4),flush=True)
    for g, kind, _ in rows('landuse_a',"fclass in ('park','recreation_ground','forest','grass','residential','industrial')"):
        key = {'forest':'wood','industrial':'urban','residential':'urban'}.get(kind,'green')
        threshold = {'wood':.000019, 'urban':.000009, 'green':.00000045}[key]
        if g.area > threshold:
            draw(key,g.simplify(.00021 if key=='wood' else .00009,preserve_topology=False))
    for g, _, _ in rows('water_a',"fclass IN ('riverbank','reservoir','water','dock')"):
        if g.area >= .000003:
            draw('water',g.simplify(.00009,preserve_topology=False))
    for g, _, _ in rows('waterways',"fclass='river'"):
        draw('river',g.simplify(.000095))
    for g, _, _ in rows('railways',"fclass IN ('rail','light_rail','narrow_gauge','subway')"):
        draw('rail',g.simplify(PRECISION))
    print('land and rail',len(tiles),flush=True)
    roads = {
        'motorway':'express','trunk':'express','motorway_link':'main','trunk_link':'main',
        'primary':'main','primary_link':'major','secondary':'major','tertiary':'minor',
        'unclassified':'local','residential':'local','living_street':'local','pedestrian':'local'
    }
    for g, kind, name in rows('roads','fclass IN '+str(tuple(roads))):
        key = roads[kind]
        if key == 'local' and g.length < .00055:
            continue
        draw(key,g.simplify(PRECISION),name if key!='local' else '')
    print('roads',len(tiles),flush=True)
    for table, clause in [('places',"fclass IN ('national_capital','city','town','suburb','village')"),
                          ('transport',"fclass='railway_station'")]:
        for g, kind, name in rows(table,clause):
            if name and len(name)<=10:
                for i,j,_ in chunks(g):
                    level = 2 if kind=='railway_station' else 1 if kind=='village' else 0
                    tiles[i,j]['names'].append([round(g.x*SCALE),round(g.y*SCALE),name,level])

    db.close()
    directory.mkdir(exist_ok=True,parents=True)
    sizes = []
    names = []
    for (i,j), tile in sorted(tiles.items()):
        if not tile.get('land'):
            continue
        key = f'{i}-{j}'
        names.append(key)
        tile['labels']=sorted(tile.get('labels',[]),key=lambda a:-a[-1])
        data=json.dumps(tile,ensure_ascii=False,separators=(',',':')).encode()
        sizes.append(len(data))
        (directory/(key+'.json')).write_bytes(data)
    (directory/'index.json').write_bytes(json.dumps(names,separators=(',',':')).encode())
    print(len(sizes),'tiles, total',sum(sizes),'bytes, largest',max(sizes))


if __name__=='__main__':
    build(Path(sys.argv[1]),Path(sys.argv[2]))
