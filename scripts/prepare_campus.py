"""Convert the archived OSM extract into a source-linked campus geometry dataset.
No surveying accuracy is implied. All transformations, relation assemblies, and height assumptions are explicit.
"""
import json, math, xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
raw = ET.parse(ROOT / 'RVCE Research/data/osm_campus_area.osm').getroot()
nodes = {n.attrib['id']: (float(n.attrib['lon']), float(n.attrib['lat'])) for n in raw.findall('node')}
node_tags = {n.attrib['id']: {t.attrib['k']: t.attrib['v'] for t in n.findall('tag')} for n in raw.findall('node')}
ways = {
    w.attrib['id']: {
        'refs': [nd.attrib['ref'] for nd in w.findall('nd')],
        'tags': {t.attrib['k']: t.attrib['v'] for t in w.findall('tag')},
    }
    for w in raw.findall('way')
}

reference = json.loads((ROOT / 'RVCE Research/data/osm_campus_reference.json').read_text(encoding='utf-8'))['data']['elements']
boundary = next(e for e in reference if e['type'] == 'way')
poly = [nodes[str(n)] for n in boundary['nodes']]
origin = [(min(p[0] for p in poly) + max(p[0] for p in poly)) / 2, (min(p[1] for p in poly) + max(p[1] for p in poly)) / 2]


def convert(p):
    return [
        round((p[0] - origin[0]) * 111320 * math.cos(math.radians(origin[1])) / 6, 4),
        round(-(p[1] - origin[1]) * 111320 / 6, 4),
    ]


def inside_ring(x, y, ring):
    yes = False
    for a, b in zip(ring, ring[1:]):
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]:
            yes = not yes
    return yes


def inside(x, y):
    return inside_ring(x, y, poly)


# Assemble multipolygon building relations (e.g. Mechanical, Chemical, Biotech, Krishna & Diamond Jubilee Hostels).
rel_outer_meta = {}
for rel in raw.findall('relation'):
    rtags = {t.attrib['k']: t.attrib['v'] for t in rel.findall('tag')}
    if 'building' not in rtags:
        continue
    outers = []
    inners = []
    for m in rel.findall('member'):
        if m.attrib['type'] != 'way':
            continue
        wid = m.attrib['ref']
        if wid not in ways:
            continue
        if m.attrib.get('role') == 'inner':
            inners.append(wid)
        else:
            outers.append(wid)
    inner_polys = []
    for iwid in inners:
        ipts = [nodes[nid] for nid in ways[iwid]['refs'] if nid in nodes]
        if len(ipts) >= 3:
            ic = (sum(p[0] for p in ipts) / len(ipts), sum(p[1] for p in ipts) / len(ipts))
            inner_polys.append((iwid, ipts, ic))
    for owid in outers:
        opts = [nodes[nid] for nid in ways[owid]['refs'] if nid in nodes]
        if len(opts) < 3:
            continue
        closed_opts = opts if opts[0] == opts[-1] else opts + [opts[0]]
        matched_inners = [convert_ring for _, ipts, ic in inner_polys if inside_ring(ic[0], ic[1], closed_opts) for convert_ring in [[convert(p) for p in ipts]]]
        rel_outer_meta[owid] = {
            'rel_id': rel.attrib['id'],
            'tags': rtags,
            'holes': matched_inners,
        }


mapping = {
    '133051269': 'cse',
    '133052110': 'civil',
    '133052270': 'ece',
    '133052402': 'library',
    '133052927': 'ase-ise',
    '133053007': 'admin',
    '133053072': 'innovation-hub',
    '133053117': 'iem',
    '133117327': 'eee',
    '133259801': 'ete',
    '513025074': 'food-court',
    '1313225783': 'parking',
    '636268134': 'garden',
    '132995521': 'ai-mca',
}

PHOTO_LEVEL_OVERRIDES = {
    '133117221': (
        5,
        'Estimated 5 levels (ground stilt + 4 upper floors × 3.2 m = 16.0 m) from official RVCE Hostel1.JPG and 2012 Wikimedia Commons photo; OSM omits building:levels',
    ),
}

data = {
    'origin_lon_lat': origin,
    'metres_per_scene_unit': 6,
    'projection': 'Local equirectangular tangent approximation: x=(lon-lon0)*111320*cos(lat0)/6, z=-(lat-lat0)*111320/6. North=-z. Not a cadastral projection.',
    'source': 'https://www.openstreetmap.org/way/55685638',
    'attribution': '© OpenStreetMap contributors · ODbL',
    'retrieved_date': '2026-11-04',
    'height_policy': 'Explicit OSM height if present; otherwise OSM way/relation building:levels × assumed 3.2 m; photo-verified level count where OSM omits levels (documented per building); 4.2 m for open roof canopies (building=roof); otherwise assumed 9.6 m. Facades, window placement and roof details are illustrative.',
    'boundary': [convert(p) for p in poly],
    'buildings': [],
    'roads': [],
    'green': [],
    'trees': [],
    'parking_areas': [],
    'entrances': [],
    'street_lamps': [],
    'landmarks': [],
    'context_pois': [],
    'context_rivers': [],
    'context_roads': [],
    'context_metro': {'viaducts': [], 'stations': []},
    'main_gate': None,
}

COURTYARD_GREEN_NAMES = {
    '636268134': 'Mechanical Courtyard Garden',
    '695545687': 'Biotechnology Courtyard Garden',
    '695545710': 'Chemical Courtyard Garden',
    '1286468162': 'Krishna Hostel Courtyard Lawn',
}


def fallback_feature_name(key, tags):
    if 'building' in tags:
        if key == '133052402':
            return 'Central Library'
        if tags.get('building') == 'roof':
            return 'Open roof canopy'
        return f'Campus building {key[-4:]}'
    if key in COURTYARD_GREEN_NAMES:
        return COURTYARD_GREEN_NAMES[key]
    if tags.get('leisure') == 'outdoor_seating':
        return f'Outdoor seating area {key[-4:]}'
    if tags.get('leisure') == 'garden':
        return f'Campus garden {key[-4:]}'
    if tags.get('leisure') == 'park':
        return f'Campus park {key[-4:]}'
    if tags.get('landuse') == 'grass':
        return f'Campus lawn {key[-4:]}'
    return f'Campus green area {key[-4:]}'


building_node_lookup = {}

for key, w in ways.items():
    wtags = w['tags']
    rmeta = rel_outer_meta.get(key)
    tags = dict(rmeta['tags']) if rmeta else {}
    tags.update(wtags)
    tags.pop('type', None)

    pts = [nodes[nid] for nid in w['refs'] if nid in nodes]
    if len(pts) < 2:
        continue
    centre = [sum(p[i] for p in pts) / len(pts) for i in [0, 1]]
    if not inside(*centre):
        continue

    geometry = [convert(p) for p in pts]
    default_name = fallback_feature_name(key, tags)
    display_name = 'Cricket Ground (CS Ground)' if key == '1313225783' else tags.get('name', default_name)
    src_url = f"https://www.openstreetmap.org/relation/{rmeta['rel_id']}" if (rmeta and 'name' not in wtags and 'building' not in wtags) else f'https://www.openstreetmap.org/way/{key}'

    feature = {
        'id': mapping.get(key, f'osm-{key}'),
        'osm_id': key,
        'name': display_name,
        'points': geometry,
        'centroid': convert(centre),
        'tags': tags,
        'source_url': src_url,
    }
    if rmeta and rmeta['holes']:
        feature['holes'] = rmeta['holes']

    if 'building' in tags:
        is_roof = tags.get('building') == 'roof'
        height = 4.2 if is_roof else 9.6
        basis = 'OSM open roof structure · assumed 4.2 m' if is_roof else 'assumed 9.6 m'
        try:
            if 'height' in tags:
                height = float(tags['height'].replace(' m', ''))
                basis = 'OSM height tag (not field-verified)'
            elif 'building:levels' in tags:
                lvl = max(1, float(tags['building:levels']))
                height = lvl * 3.2
                basis = 'OSM levels × assumed 3.2 m per level'
            elif key in PHOTO_LEVEL_OVERRIDES:
                lvl, pbasis = PHOTO_LEVEL_OVERRIDES[key]
                height = lvl * 3.2
                basis = pbasis
        except ValueError:
            pass
        feature.update(height_m=height, height_units=height / 6, height_basis=basis)
        data['buildings'].append(feature)
        for nid in w['refs']:
            building_node_lookup.setdefault(nid, []).append(feature)
    elif 'highway' in wtags:
        try:
            width = float(wtags.get('width', '5' if wtags['highway'] == 'service' else '1.5'))
        except ValueError:
            width = 1.5
        feature['width_units'] = width / 6
        data['roads'].append(feature)
    elif wtags.get('leisure') in ['garden', 'park', 'pitch', 'outdoor_seating'] or wtags.get('landuse') in ['grass', 'recreation_ground']:
        data['green'].append(feature)
    elif wtags.get('amenity') in ['parking', 'motorcycle_parking']:
        data['parking_areas'].append({
            'id': feature['id'],
            'points': geometry,
            'kind': wtags['amenity'],
            'covered': wtags.get('covered') == 'yes',
        })


def nearest_wall_outward_angle(bldg, pt):
    rings = [bldg['points']] + bldg.get('holes', [])
    best_dist = 1e9
    best_angle = 0.0
    outer = bldg['points'] if bldg['points'][0] == bldg['points'][-1] else bldg['points'] + [bldg['points'][0]]
    holes = [h if h[0] == h[-1] else h + [h[0]] for h in bldg.get('holes', [])]

    def in_solid(x, z):
        if not inside_ring(x, z, outer):
            return False
        return not any(inside_ring(x, z, hr) for hr in holes)

    for ring in rings:
        r = ring if ring[0] == ring[-1] else ring + [ring[0]]
        for a, b in zip(r, r[1:]):
            dx, dz = b[0] - a[0], b[1] - a[1]
            l2 = dx * dx + dz * dz
            if l2 < 1e-8:
                continue
            t = max(0.0, min(1.0, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dz) / l2))
            px, pz = a[0] + t * dx, a[1] + t * dz
            d = math.hypot(pt[0] - px, pt[1] - pz)
            if d < best_dist:
                best_dist = d
                length = math.sqrt(l2)
                nx, nz = -dz / length, dx / length
                # Test which normal points outside solid masonry
                if in_solid(px + nx * 0.15, pz + nz * 0.15):
                    nx, nz = -nx, -nz
                best_angle = math.atan2(nx, nz)
    return best_angle


for nid, coords in nodes.items():
    if not inside(*coords):
        continue
    tags = node_tags[nid]
    pt = convert(coords)
    if tags.get('natural') == 'tree':
        data['trees'].append(pt)
    if tags.get('highway') == 'street_lamp':
        data['street_lamps'].append({'id': nid, 'point': pt, 'mount': tags.get('lamp_mount', 'pole')})
    if 'entrance' in tags:
        bmatches = building_node_lookup.get(nid, [])
        if bmatches:
            b = bmatches[0]
            data['entrances'].append({
                'id': nid,
                'kind': tags['entrance'],
                'building_id': b['id'],
                'point': pt,
                'angle': round(nearest_wall_outward_angle(b, pt), 4),
            })
    if tags.get('historic') == 'memorial' or tags.get('tourism') == 'artwork' or tags.get('amenity') == 'place_of_worship':
        data['landmarks'].append({
            'id': nid,
            'kind': tags.get('historic') or tags.get('tourism') or tags.get('amenity'),
            'name': tags.get('name', 'Campus landmark'),
            'point': pt,
        })

# Add Mysore Road (NH275), Pattanagere Metro viaduct/station, and Main Gate outside context (clipped to [-100..90, -85..70]).
def in_context_box(pt):
    return -100 <= pt[0] <= 90 and -85 <= pt[1] <= 70

for wid, w in ways.items():
    wtags = w['tags']
    pts = [convert(nodes[nid]) for nid in w['refs'] if nid in nodes]
    if len(pts) < 2:
        continue
    clipped = [p for p in pts if in_context_box(p)]
    if len(clipped) < 2:
        continue
    if wtags.get('name') == 'Mysore Road':
        data['context_roads'].append({'id': wid, 'name': 'Mysore Road (NH275)', 'points': clipped, 'width_units': 2.2})
    elif wtags.get('railway') == 'subway' and wtags.get('bridge') == 'viaduct':
        data['context_metro']['viaducts'].append({'id': wid, 'name': wtags.get('name', 'Namma Metro Purple Line'), 'points': clipped})
    elif wid == '1054822214' or (wtags.get('waterway') == 'river' and wtags.get('name') == 'Vrishabhavati'):
        river_pts = [p for p in pts if -20 <= p[0] <= 95 and -65 <= p[1] <= 75]
        if len(river_pts) >= 2:
            data['context_rivers'].append({'id': wid, 'name': 'Vrishabhavati River', 'points': river_pts})

for nid, coords in nodes.items():
    tags = node_tags[nid]
    pt = convert(coords)
    if tags.get('railway') == 'station' and in_context_box(pt):
        data['context_metro']['stations'].append({'id': nid, 'name': tags.get('name', 'Metro Station'), 'point': pt})
    if inside(*coords) or in_context_box(pt):
        if tags.get('amenity') in ('clinic', 'post_office', 'atm', 'drinking_water') or nid == '248677023':
            kind = 'bus_stop' if nid == '248677023' else tags.get('amenity')
            if inside(*coords) or nid == '248677023':
                data['context_pois'].append({
                    'id': nid,
                    'kind': kind,
                    'name': tags.get('name', kind.replace('_', ' ').title()),
                    'point': pt,
                })

if '11121305581' in nodes and '11372835915' in nodes:
    g1 = convert(nodes['11121305581'])
    g2 = convert(nodes['11372835915'])
    mx, mz = round((g1[0] + g2[0]) / 2, 4), round((g1[1] + g2[1]) / 2, 4)
    # Gate spans between right gate node g1 and left gate node g2; orient face perpendicular toward Mysore Rd (-z).
    dx, dz = g2[0] - g1[0], g2[1] - g1[1]
    gate_angle = round(-math.atan2(dz, dx), 4)
    data['main_gate'] = {'point': [mx, mz], 'width': round(math.hypot(dx, dz), 4), 'angle': gate_angle}

(ROOT / 'frontend/src/campus-geographic.json').write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding='utf-8')
print({k: len(data[k]) for k in ['buildings', 'roads', 'green', 'trees', 'parking_areas', 'entrances', 'street_lamps', 'landmarks']})
print('Mapped levels buildings:', sum(1 for b in data['buildings'] if 'building:levels' in b['tags']))
print('Buildings with courtyards:', [b['name'] for b in data['buildings'] if b.get('holes')])
