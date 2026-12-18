import os
import re
import zipfile
from datetime import datetime

def apply_asset_cache_busting(base_dir, build_version):
    html_files = [
        'index.html',
        'Bihar.html',
        'India.html',
        'Bihar_Lightning.html',
        'India_Lightning.html',
        'sidebar.html',
        'footer.html'
    ]

    # Match <script ... src="local/path.js(?v=...)"> or <link ... href="local/path.css(?v=...)">
    # Skip external URLs (http://, https://, //)
    pattern = re.compile(
        r'((?:src|href)=["\'])(?!https?://|//)([^"\'#?]+\.(?:js|css))(?:\?[^"\']*)?(["\'])',
        re.IGNORECASE
    )

    updated_count = 0
    for fname in html_files:
        fpath = os.path.join(base_dir, fname)
        if not os.path.exists(fpath):
            continue
        with open(fpath, 'r', encoding='utf-8', errors='ignore') as f:
            content = f.read()

        new_content, num_subs = pattern.subn(rf'\g<1>\g<2>?v={build_version}\g<3>', content)
        if num_subs > 0:
            with open(fpath, 'w', encoding='utf-8') as f:
                f.write(new_content)
            updated_count += num_subs
            print(f"  * Stamped {num_subs} local assets in {fname} with ?v={build_version}")

    print(f"Cache-busting applied: {updated_count} asset references updated.")

def build_zip():
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
    build_version = datetime.now().strftime('%Y%m%d_%H%M%S')
    print(f"Applying automated cache-busting version: {build_version}")
    apply_asset_cache_busting(base_dir, build_version)

    output_zip = os.path.join(base_dir, 'weatherx_hostinger_deploy.zip')
    print(f"\nCreating ultra-lightweight clean Hostinger package at: {output_zip}")

    # Static Code & Asset Folders to include completely
    include_folders = [
        'Geojson',
        'api',
        'css',
        'js',
        'analysis',
        'logo',
        'vendor'
    ]

    # Root files to include
    include_root_files = [
        '.htaccess',
        'index.html',
        'Bihar.html',
        'India.html',
        'Bihar_Lightning.html',
        'India_Lightning.html',
        'cron_fetch_lightning.php',
        'fetch_lightning.php',
        'fetch_nova_lightning.php',
        'sidebar.html',
        'footer.html',
        'biharmausam_raster.tif'
    ]

    # Patterns to ignore globally
    ignore_patterns = [
        '.git', '.vscode', '.agents', '.dots', '__pycache__',
        'scratch', 'tests', 'docs', '_reference', '.bak', '.tmp',
        'lightning.sqlite'
    ]

    total_files = 0
    with zipfile.ZipFile(output_zip, 'w', zipfile.ZIP_DEFLATED) as zipf:
        # 1. Add root files
        for f in include_root_files:
            file_path = os.path.join(base_dir, f)
            if os.path.exists(file_path):
                zipf.write(file_path, f)
                total_files += 1
                print(f"  + Added root file: {f}")

        # 2. Add static code and asset folders
        for folder in include_folders:
            folder_path = os.path.join(base_dir, folder)
            if not os.path.exists(folder_path):
                continue
            for root, dirs, files in os.walk(folder_path):
                dirs[:] = [d for d in dirs if not any(ign in d for ign in ignore_patterns)]
                for file in files:
                    if any(file.endswith(ign) or ign in file for ign in ignore_patterns):
                        continue
                    full_path = os.path.join(root, file)
                    rel_path = os.path.relpath(full_path, base_dir)
                    zipf.write(full_path, rel_path)
                    total_files += 1

        # 3. Add clean data/ folder: only master coding/GIS/feed files and clean cache directory structures
        live_lightning_scaffolds = {
            'live_lightning_iitm.json',
            'live_lightning_iitm_180m.json',
            'live_lightning_ildn.json',
            'live_lightning.json'
        }
        data_dir = os.path.join(base_dir, 'data')
        if os.path.exists(data_dir):
            for item in os.listdir(data_dir):
                item_path = os.path.join(data_dir, item)
                if os.path.isfile(item_path):
                    if item in live_lightning_scaffolds:
                        # Ship clean empty scaffold so Hostinger never displays frozen snapshot strikes
                        rel_path = os.path.relpath(item_path, base_dir)
                        zipf.writestr(rel_path, '{"status":"init","records":[],"strokes":[]}')
                        total_files += 1
                    elif not any(item.endswith(ign) for ign in ['.bak', '.tmp', '.log']):
                        rel_path = os.path.relpath(item_path, base_dir)
                        zipf.write(item_path, rel_path)
                        total_files += 1
                elif os.path.isdir(item_path):
                    # It's a cache directory (cache, dwr, archives, etc.)
                    if os.path.basename(item_path) == 'archives':
                        continue
                    dir_rel = os.path.relpath(item_path, base_dir).replace('\\', '/') + '/.gitkeep'
                    zipf.writestr(dir_rel, '')
                    total_files += 1

        # 4. Pre-scaffold all 26 IMD radar station & GlobalIR cache directories so Hostinger never hits mkdir errors
        radar_codes = [
            'ptn', 'delhi', 'kol', 'vrv', 'lkn', 'bhp', 'hyd', 'cni', 'vsk',
            'pdp', 'jpr', 'koc', 'ptl', 'agt', 'mbr', 'shr', 'kkl', 'mpt',
            'gop', 'goa', 'srn', 'mks', 'bhj', 'ngp', 'cpj', 'tvm', 'globalir'
        ]
        for rcode in radar_codes:
            zipf.writestr(f'data/cache/radar/{rcode}/.gitkeep', '')
            total_files += 1

        # 5. Pre-scaffold data/archives/, data/cache/point_fcst/, data/cache/ogimet/ & data/cache/intel_cache/
        zipf.writestr('data/archives/.gitkeep', '')
        zipf.writestr('data/cache/point_fcst/.gitkeep', '')
        zipf.writestr('data/cache/ogimet/.gitkeep', '')
        zipf.writestr('data/cache/intel_cache/.gitkeep', '')
        total_files += 4

    zip_size_mb = os.path.getsize(output_zip) / (1024 * 1024)
    print(f"\n✅ ULTRA-LIGHTWEIGHT PACKAGE READY: weatherx_hostinger_deploy.zip ({zip_size_mb:.2f} MB, {total_files} files)")

if __name__ == '__main__':
    build_zip()
