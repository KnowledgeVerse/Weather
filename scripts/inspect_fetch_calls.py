import re

for filename in ['Bihar.html', 'India.html']:
    with open(filename, 'r', encoding='utf-8', errors='ignore') as f:
        content = f.read()
    
    # search for fetch or ajax calls related to lightning or data
    fetch_calls = re.findall(r'fetch\([^\)]+\)', content)
    print(f"=== {filename} ===")
    print(f"Total fetch calls: {len(fetch_calls)}")
    for fc in fetch_calls:
        if any(k in fc.lower() for k in ['lightning', 'live', 'stroke', 'api', 'json']):
            print("  ", fc[:120])
