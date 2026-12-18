import re

for filename in ['Bihar.html', 'India.html']:
    with open(filename, 'r', encoding='utf-8', errors='ignore') as f:
        html = f.read()
    scripts = re.findall(r'<script\s+[^>]*src=["\']([^"\']+)["\']', html)
    links = re.findall(r'<link\s+[^>]*href=["\']([^"\']+\.css[^"\']*)["\']', html)
    print(f"=== {filename} ===")
    print(f"Total scripts: {len(scripts)}")
    for s in scripts:
        if not s.startswith('http') and not s.startswith('//'):
            print(f"  script: {s}")
    for l in links:
        if not l.startswith('http') and not l.startswith('//'):
            print(f"  css: {l}")
