"""
scripts/ingest_india_cities_aqi.py
Reads files/India_States_Cities_LatLong.xlsx and generates data/india_all_cities_aqi.json
with 36 States/UTs, 717 cities, tier classifications, and regional CPCB baseline models.
"""

import json
import math
import os
import openpyxl

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
XLSX_PATH = os.path.join(BASE_DIR, "files", "India_States_Cities_LatLong.xlsx")
OUT_PATH = os.path.join(BASE_DIR, "data", "india_all_cities_aqi.json")

# Major Tier-1 urban hubs (beyond State Capitals) for mid-zoom visibility (Zoom 6-7)
TIER_1_CITIES = {
    "Delhi", "New Delhi", "Mumbai", "Kolkata", "Chennai", "Bengaluru", "Hyderabad",
    "Ahmedabad", "Pune", "Surat", "Jaipur", "Lucknow", "Kanpur", "Nagpur", "Indore",
    "Thane", "Bhopal", "Visakhapatnam", "Patna", "Vadodara", "Ghaziabad", "Ludhiana",
    "Agra", "Nashik", "Faridabad", "Meerut", "Rajkot", "Varanasi", "Srinagar",
    "Aurangabad", "Dhanbad", "Amritsar", "Navi Mumbai", "Prayagraj", "Allahabad",
    "Howrah", "Ranchi", "Jabalpur", "Gwalior", "Vijayawada", "Jodhpur", "Madurai",
    "Raipur", "Kota", "Chandigarh", "Guwahati", "Solapur", "Hubli-Dharwad", "Mysuru",
    "Tiruchirappalli", "Bareilly", "Aligarh", "Tiruppur", "Moradabad", "Jalandhar",
    "Bhubaneswar", "Salem", "Warangal", "Guntur", "Bhiwandi", "Saharanpur",
    "Gorakhpur", "Bikaner", "Amravati", "Noida", "Jamshedpur", "Bhilai", "Cuttack",
    "Firozabad", "Kochi", "Bhavnagar", "Dehradun", "Durgapur", "Asansol", "Nanded",
    "Kolhapur", "Ajmer", "Gulbarga", "Jamnagar", "Ujjain", "Loni", "Siliguri",
    "Jhansi", "Ulhasnagar", "Jammu", "Sangli-Miraj & Kupwad", "Mangaluru", "Erode",
    "Belagavi", "Ambattur", "Tirunelveli", "Malegaon", "Gaya", "Muzaffarpur",
    "Bhagalpur", "Begusarai", "Darbhanga", "Hajipur", "Gurugram", "Panchkula",
    "Panipat", "Shimla", "Aizawl", "Gangtok", "Shillong", "Imphal", "Kohima",
    "Itanagar", "Agartala", "Panaji", "Puducherry", "Port Blair", "Leh", "Kavaratti"
}

# Regional baseline PM2.5 (µg/m³) reflecting India's climatological & industrial airsheds
STATE_BASELINES = {
    "Delhi (NCT)": 310.0,
    "Haryana": 245.0,
    "Bihar": 235.0,
    "Uttar Pradesh": 230.0,
    "Punjab": 205.0,
    "Rajasthan": 185.0,
    "West Bengal": 175.0,
    "Jharkhand": 170.0,
    "Chhattisgarh": 150.0,
    "Madhya Pradesh": 145.0,
    "Gujarat": 140.0,
    "Maharashtra": 125.0,
    "Odisha": 130.0,
    "Chandigarh": 195.0,
    "Uttarakhand": 115.0,
    "Telangana": 100.0,
    "Andhra Pradesh": 95.0,
    "Assam": 110.0,
    "Tripura": 95.0,
    "Jammu and Kashmir": 80.0,
    "Tamil Nadu": 75.0,
    "Karnataka": 65.0,
    "Dadra and Nagar Haveli and Daman and Diu": 105.0,
    "Puducherry": 65.0,
    "Goa": 55.0,
    "Kerala": 50.0,
    "Himachal Pradesh": 42.0,
    "Meghalaya": 35.0,
    "Manipur": 40.0,
    "Nagaland": 38.0,
    "Ladakh": 28.0,
    "Sikkim": 24.0,
    "Mizoram": 20.0,
    "Arunachal Pradesh": 22.0,
    "Andaman and Nicobar Islands": 25.0,
    "Lakshadweep": 22.0
}

# Specific well-known industrial/pollution hotspot overrides
CITY_HOTSPOTS = {
    "Begusarai": 340.0,
    "Hajipur": 305.0,
    "Patna": 285.0,
    "Muzaffarpur": 280.0,
    "Darbhanga": 265.0,
    "Gaya": 245.0,
    "Delhi": 330.0,
    "New Delhi": 315.0,
    "Ghaziabad": 335.0,
    "Noida": 310.0,
    "Gurugram": 295.0,
    "Faridabad": 305.0,
    "Kanpur": 275.0,
    "Lucknow": 255.0,
    "Bhiwadi": 310.0,
    "Dhanbad": 240.0,
    "Singrauli": 245.0,
    "Korba": 220.0,
    "Byrnihat": 275.0,
    "Aizawl": 16.0,
    "Gangtok": 18.0,
    "Madikeri": 22.0,
    "Ooty": 25.0
}

def main():
    wb = openpyxl.load_workbook(XLSX_PATH, data_only=True)
    s_summary = wb["State Summary"]
    s_cities = wb["Cities Lat-Long"]

    states = {}
    for r in range(2, s_summary.max_row + 1):
        st_name = s_summary.cell(r, 2).value
        if not st_name:
            continue
        st_name = str(st_name).strip()
        cap_name = s_summary.cell(r, 4).value
        cap_lat = s_summary.cell(r, 6).value
        cap_lon = s_summary.cell(r, 7).value
        st_type = s_summary.cell(r, 3).value
        if cap_lat is not None and cap_lon is not None:
            states[st_name] = {
                "name": st_name,
                "type": str(st_type).strip() if st_type else "State",
                "capital": str(cap_name).strip() if cap_name else st_name,
                "lat": round(float(cap_lat), 4),
                "lon": round(float(cap_lon), 4),
                "cities_count": 0
            }

    cities = []
    seen_ids = set()

    for r in range(2, s_cities.max_row + 1):
        st_name = s_cities.cell(r, 2).value
        city_name = s_cities.cell(r, 4).value
        lat = s_cities.cell(r, 5).value
        lon = s_cities.cell(r, 6).value
        is_cap_raw = s_cities.cell(r, 7).value

        if not st_name or not city_name or lat is None or lon is None:
            continue

        st_name = str(st_name).strip()
        city_name = str(city_name).strip()
        lat_f = round(float(lat), 4)
        lon_f = round(float(lon), 4)
        is_cap = bool(is_cap_raw and "yes" in str(is_cap_raw).lower())

        # Ensure state exists in states dictionary
        if st_name not in states:
            states[st_name] = {
                "name": st_name,
                "type": "State/UT",
                "capital": city_name if is_cap else city_name,
                "lat": lat_f,
                "lon": lon_f,
                "cities_count": 0
            }

        states[st_name]["cities_count"] += 1

        # Determine City Tier
        if is_cap or city_name in TIER_1_CITIES:
            tier = 1
        elif states[st_name]["cities_count"] <= 8:
            tier = 2
        else:
            tier = 3

        # Calculate realistic baseline PM2.5 and PM10
        state_base = STATE_BASELINES.get(st_name, 110.0)
        if city_name in CITY_HOTSPOTS:
            base_pm25 = CITY_HOTSPOTS[city_name]
        else:
            # Deterministic spatial variation around state baseline
            spatial_factor = 1.0 + 0.18 * math.sin(lat_f * 3.7 + lon_f * 2.3)
            tier_factor = 1.12 if tier == 1 else (0.98 if tier == 2 else 0.88)
            base_pm25 = round(max(12.0, state_base * spatial_factor * tier_factor), 1)

        base_pm10 = round(base_pm25 * 1.38 + 15.0, 1)

        # Build unique ID
        safe_st = "".join(c for c in st_name.upper() if c.isalnum())[:4]
        safe_ct = "".join(c for c in city_name.upper() if c.isalnum())[:8]
        cid = f"IN_{safe_st}_{safe_ct}"
        counter = 1
        orig_cid = cid
        while cid in seen_ids:
            counter += 1
            cid = f"{orig_cid}_{counter}"
        seen_ids.add(cid)

        cities.append({
            "id": cid,
            "name": city_name,
            "state": st_name,
            "lat": lat_f,
            "lon": lon_f,
            "is_capital": is_cap,
            "tier": tier,
            "base_pm25": base_pm25,
            "base_pm10": base_pm10,
            "dominant": "PM2.5" if base_pm25 >= 50 else "PM10"
        })

    output = {
        "meta": {
            "source": "India_States_Cities_LatLong.xlsx",
            "total_states": len(states),
            "total_cities": len(cities)
        },
        "states": states,
        "cities": cities
    }

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2, ensure_ascii=False)

    print(f"Successfully ingested {len(states)} States/UTs and {len(cities)} Cities -> {OUT_PATH}")

if __name__ == "__main__":
    main()
