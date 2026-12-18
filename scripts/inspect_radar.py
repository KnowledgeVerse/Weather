with open('India_Lightning.html', 'r', encoding='utf-8') as f:
    text = f.read()

start = text.find('id="wlsLayerSwitcher"')
end = text.find('id="wls3dExploreDrawer"')
print('=== wlsLayerSwitcher in India_Lightning.html ===')
print(text[start:end])
