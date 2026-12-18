#!/usr/bin/env python3
"""
fetch_nova_satellite.py — Real-Time IMD NOVA Himawari-9 Satellite Frames Ingestion
Logs into https://nova.imd.gov.in/ with session persistence and fetches the latest frames.
"""
import urllib.request
import urllib.parse
import ssl
import http.cookiejar
import re
import json
import datetime
import os
import sys

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, 'data')
CACHE_FILE = os.path.join(DATA_DIR, 'satellite_frames_cache.json')
SESSION_FILE = os.path.join(DATA_DIR, 'nova_session.json')
CREDS_FILE = os.path.join(DATA_DIR, 'nova_credentials.json')

os.makedirs(DATA_DIR, exist_ok=True)

# Default credentials
nova_user = 'IMDNowcast'
nova_pass = 'IMdN)wCAst@!@#'

if os.path.exists(CREDS_FILE):
    try:
        with open(CREDS_FILE, 'r', encoding='utf-8') as f:
            c = json.load(f)
            if 'credentials' in c:
                nova_user = c['credentials'].get('user_id', nova_user)
                nova_pass = c['credentials'].get('password', nova_pass)
    except Exception as e:
        print(f"Warning loading creds: {e}", file=sys.stderr)

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

cj = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(
    urllib.request.HTTPCookieProcessor(cj),
    urllib.request.HTTPSHandler(context=ctx)
)

def login():
    # 1. GET login page for CSRF token
    req = urllib.request.Request(
        'https://nova.imd.gov.in/login/',
        headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    )
    resp = opener.open(req, timeout=15)
    html = resp.read().decode('utf-8', errors='ignore')
    csrf_m = re.search(r'name=["\']csrfmiddlewaretoken["\']\s+value=["\']([^"\']+)["\']', html)
    csrf = csrf_m.group(1) if csrf_m else ''
    if not csrf:
        for c in cj:
            if c.name == 'csrftoken':
                csrf = c.value
                break
    
    if not csrf:
        raise RuntimeError("Failed to extract CSRF token from NOVA login page")

    # 2. POST login
    post_data = urllib.parse.urlencode({
        'csrfmiddlewaretoken': csrf,
        'user_id': nova_user,
        'password': nova_pass,
        'action': 'login'
    }).encode('utf-8')

    req2 = urllib.request.Request(
        'https://nova.imd.gov.in/login/',
        data=post_data,
        headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Referer': 'https://nova.imd.gov.in/login/',
            'Origin': 'https://nova.imd.gov.in'
        }
    )
    opener.open(req2, timeout=20)
    
    cookies = {c.name: c.value for c in cj}
    if 'sessionid' in cookies:
        sess_data = {
            'sessionid': cookies['sessionid'],
            'csrftoken': cookies.get('csrftoken', csrf),
            'time': int(datetime.datetime.now().timestamp())
        }
        with open(SESSION_FILE, 'w', encoding='utf-8') as f:
            json.dump(sess_data, f, indent=2)
        return sess_data
    raise RuntimeError("NOVA Login succeeded but sessionid cookie missing")

def fetch_frames(hours=8):
    now = datetime.datetime.now(datetime.timezone.utc)
    end_iso = now.strftime('%Y-%m-%dT%H:%M:%SZ')
    start_iso = (now - datetime.timedelta(hours=hours)).strftime('%Y-%m-%dT%H:%M:%SZ')

    url = f'https://nova.imd.gov.in/api/satellite/frames/?start={start_iso}&end={end_iso}'
    req = urllib.request.Request(
        url,
        headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Referer': 'https://nova.imd.gov.in/nova/tracking/',
            'X-Requested-With': 'XMLHttpRequest'
        }
    )
    resp = opener.open(req, timeout=25)
    data_str = resp.read().decode('utf-8')
    data = json.loads(data_str)
    
    if data and data.get('frames'):
        with open(CACHE_FILE, 'w', encoding='utf-8') as f:
            f.write(data_str)
        print(f"SUCCESS: Fetched {len(data['frames'])} live satellite frames.")
        print(f"Latest observation: {data['frames'][-1].get('observation_time')}")
        return data
    else:
        raise RuntimeError("No frames in response from NOVA")

def main():
    print("Authenticating with IMD NOVA...")
    login()
    print("Fetching live satellite frames...")
    data = fetch_frames(hours=8)
    return 0

if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)
