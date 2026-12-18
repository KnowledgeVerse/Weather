import json
import os
import re

def main():
    base = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
    airports = json.load(open(os.path.join(base, '_reference/Metar Analysis/data/airports.json'), encoding='utf-8'))
    stations = json.load(open(os.path.join(base, '_reference/MeteoDataX/server/src/registry/stations.json'), encoding='utf-8'))
    lm = open(os.path.join(base, '_reference/Metar Analysis/js/liveMapApp.js'), encoding='utf-8', errors='ignore').read()

    m_coords = re.findall(r"([A-Z]{4}):\s*\{\s*lat:\s*([0-9.-]+),\s*lon:\s*([0-9.-]+),\s*elev:\s*['\"]([^'\"]+)['\"]\s*\}", lm)
    coord_map = {k: {'lat': float(la), 'lon': float(lo), 'elev_str': el} for k, la, lo, el in m_coords}
    st_by_icao = {s['icao'].upper(): s for s in stations if s.get('icao')}

    master_airports = {}
    for a in airports:
        icao = (a.get('ICAO') or '').strip().upper()
        if not icao:
            continue
        c = coord_map.get(icao)
        s = st_by_icao.get(icao, {})
        lat = s.get('lat') or (c['lat'] if c else None)
        lon = s.get('lon') or (c['lon'] if c else None)
        if lat is None or lon is None:
            continue
        elev_m = s.get('elevationM')
        if elev_m is None and c:
            em = re.search(r"/\s*([0-9,]+)\s*m", c['elev_str'])
            if em:
                elev_m = int(em.group(1).replace(',', ''))
        master_airports[icao] = {
            'icao': icao,
            'iata': (a.get('IATA') or s.get('iata') or '').strip(),
            'wmo': str(s.get('wmo') or ''),
            'name': (a.get('Airport name') or s.get('name') or icao).strip(),
            'city': (a.get('Area served') or '').strip(),
            'state': (a.get('State / UT') or s.get('state') or '').strip(),
            'type': (a.get('Airport type') or s.get('type') or 'Airport').strip(),
            'operational': (a.get('Operational') or 'Yes').strip(),
            'lat': round(float(lat), 4),
            'lon': round(float(lon), 4),
            'elevation_m': elev_m if elev_m is not None else 50,
            'runways': s.get('runways') or []
        }

    for icao, c in coord_map.items():
        if icao not in master_airports:
            s = st_by_icao.get(icao, {})
            em = re.search(r"/\s*([0-9,]+)\s*m", c['elev_str'])
            master_airports[icao] = {
                'icao': icao,
                'iata': s.get('iata') or '',
                'wmo': str(s.get('wmo') or ''),
                'name': s.get('name') or (icao + ' Airport'),
                'city': '',
                'state': s.get('state') or 'India',
                'type': s.get('type') or 'Airport',
                'operational': 'Yes',
                'lat': round(c['lat'], 4),
                'lon': round(c['lon'], 4),
                'elevation_m': int(em.group(1).replace(',', '')) if em else 50,
                'runways': s.get('runways') or []
            }

    default_rwys = {
        'VOMD': [{'rwy': '09', 'heading': 90, 'lengthM': 2285}, {'rwy': '27', 'heading': 270, 'lengthM': 2285}],
        'VIDP': [{'rwy': '09', 'heading': 90, 'lengthM': 2813}, {'rwy': '27', 'heading': 270, 'lengthM': 2813}, {'rwy': '11R', 'heading': 110, 'lengthM': 4430}, {'rwy': '29L', 'heading': 290, 'lengthM': 4430}],
        'VABB': [{'rwy': '09', 'heading': 90, 'lengthM': 3445}, {'rwy': '27', 'heading': 270, 'lengthM': 3445}, {'rwy': '14', 'heading': 140, 'lengthM': 2871}, {'rwy': '32', 'heading': 320, 'lengthM': 2871}],
        'VECC': [{'rwy': '01R', 'heading': 10, 'lengthM': 3627}, {'rwy': '19L', 'heading': 190, 'lengthM': 3627}],
        'VOMM': [{'rwy': '07', 'heading': 70, 'lengthM': 3658}, {'rwy': '25', 'heading': 250, 'lengthM': 3658}],
        'VOBL': [{'rwy': '09L', 'heading': 90, 'lengthM': 4000}, {'rwy': '27R', 'heading': 270, 'lengthM': 4000}],
        'VOHS': [{'rwy': '09R', 'heading': 90, 'lengthM': 4260}, {'rwy': '27L', 'heading': 270, 'lengthM': 4260}],
        'VAAH': [{'rwy': '05', 'heading': 50, 'lengthM': 3505}, {'rwy': '23', 'heading': 230, 'lengthM': 3505}],
        'VILK': [{'rwy': '09', 'heading': 90, 'lengthM': 2744}, {'rwy': '27', 'heading': 270, 'lengthM': 2744}],
        'VEBN': [{'rwy': '09', 'heading': 90, 'lengthM': 2745}, {'rwy': '27', 'heading': 270, 'lengthM': 2745}]
    }
    for k, rws in default_rwys.items():
        if k in master_airports and not master_airports[k]['runways']:
            master_airports[k]['runways'] = rws

    out = {
        'total_airports': len(master_airports),
        'total_synop_stations': len(stations),
        'airports': sorted(master_airports.values(), key=lambda x: x['icao']),
        'synop_stations': stations
    }
    out_path = os.path.join(base, 'data/indian_airports_master.json')
    json.dump(out, open(out_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print(f"Compiled master dataset: {len(master_airports)} airports, {len(stations)} synop stations -> {out_path}")

if __name__ == '__main__':
    main()
