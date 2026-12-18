import json, re

d = json.load(open('scratch/nova_products.txt', encoding='utf-8'))
print("=== NOVA PRODUCTS ===")
for p in d.get('products', []):
    pid = p.get('id','')
    if any(k in pid.lower() for k in ['warn', 'nowcast', 'sat', 'thermal', '3d', 'district', 'alert']):
        print(f"  {pid} | {p.get('label')} | {p.get('url')}")

txt = open('scratch/nova_chunk.txt', encoding='utf-8', errors='ignore').read()
print("\n=== CHUNK IMPORTS / JS REFS ===")
print(sorted(set(re.findall(r'chunk-[a-zA-Z0-9_\-]+\.js', txt))))

print("\n=== ALL /api/ IN CHUNK ===")
apis = sorted(set(re.findall(r'/api/[a-zA-Z0-9_\-/]+', txt)))
for a in apis:
    print(" ", a)
