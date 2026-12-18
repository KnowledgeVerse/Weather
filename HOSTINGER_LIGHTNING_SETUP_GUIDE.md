# 🌦️ Weather X — Hostinger Hosting Storage & Setup Guide

---

## 🛑 1. Hostinger Storage Cleanup (809 MB Database Delete करें)

अगर आपके Hostinger अकाउंट पर डिस्क स्पेस फुल हो रहा है या डेटा बहुत ज्यादा ले रहा है, तो इन स्टेप्स से पुराने डेटाबेस को सुरक्षित रूप से डिलीट करें:

1. **Hostinger hPanel** में लॉगिन करें।
2. **File Manager** (Files → File Manager) खोलें।
3. फ़ोल्डर में जाएँ:
   `public_html` → `swfc` → `Lightning` → **`database`**
4. अंदर **`lightning.sqlite`** फाइल दिखाई देगी (साइज लगभग **800+ MB**)।
5. **`lightning.sqlite`** पर राइट-क्लिक करें और **Delete** चुनें:
   - *"Skip trash and permanently delete"* टिक कर दें।
6. **Result:** आपकी होस्टिंग पर तुरंत **800+ MB खाली (Free)** हो जाएगी!

> [!NOTE]
> अब Weather X में सभी लाइव लाइटनिंग स्ट्राइक्स बिना किसी डेटाबेस के सीधे **Lightweight Rolling JSON Cache (`< 1.5 MB`)** के जरिए रियल-टाइम में मैप पर दिखती हैं। इसलिए आगे से कभी भी डेटाबेस डिस्क स्पेस नहीं भरेगा।

---

## 📁 2. File & Navigation Structure

- **`Bihar.html`**: Bihar Interactive Weather & Doppler Radar Map (पूर्व में `Bihar_Lightning.html`)
- **`India.html`**: All-India Weather, Satellite & NWP Numerical Model Forecast Hub (पूर्व में `India_Lightning.html`)
- **`Bihar_Lightning.html`**: ऑटोमैटिक री-डायरेक्ट फाइल (`Bihar.html` पर)
- **`India_Lightning.html`**: ऑटोमैटिक री-डायरेक्ट फाइल (`India.html` पर)
- **`cron_fetch_lightning.php`**: बैकग्राउंड फेचर (डेटाबेस में लिखे बिना सिर्फ लाइव रोलिंग कैशे `data/live_lightning.json` अपडेट करता है)

---

## 🚀 3. Hostinger Deployment Checklist

1. अपने लोकल कोड के अपडेटेड फाइल्स को होस्टिंगर पर अपलोड करें:
   - `fetch_nova_lightning.php`
   - `cron_fetch_lightning.php`
   - `sidebar.html`
   - `js/sidebar_component.js`
   - `js/lightningRecords.js`
   - `Bihar.html`
   - `India.html`
   - `Bihar_Lightning.html` (Redirector)
   - `India_Lightning.html` (Redirector)
   - `api/` फ़ोल्डर की अपडेटेड फाइल्स (`db_config_lightning.php`, `db_config.php`, `records.php`, `get_lightning.php`, `get_lightning_stats.php`, `save_lightning.php`, `sync_lightning_feed.php`)
2. सुनिश्चित करें कि `data/` फ़ोल्डर की परमिशन `755` है ताकि PHP लाइव कैशे JSON लिख सके।
3. **Cron Job:**
   - Hostinger hPanel → Advanced → Cron Jobs में आपका क्रॉन जॉब चलता रह सकता है:
     ```bash
     curl -s https://biharmausam.com/swfc/Lightning/cron_fetch_lightning.php >/dev/null 2>&1
     ```
   - यह क्रॉन अब डेटाबेस नहीं बनाएगा, बल्कि सिर्फ लाइव वेदर व स्ट्राइक कैशे को ताज़ा रखेगा (साइज < 1 MB रहेगा)।
