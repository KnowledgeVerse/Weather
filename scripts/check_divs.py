for fname in ['India_Lightning.html', 'Bihar_Lightning.html']:
    with open(fname, 'r', encoding='utf-8') as f:
        text = f.read()
    start = text.find('id="weatherLayersSidebar"')
    end = text.find('id="wlsLightningSection"')
    sub = text[start:end]
    opens = sub.count('<div')
    closes = sub.count('</div')
    print(f'{fname}: opens={opens}, closes={closes}, net={opens - closes}')
