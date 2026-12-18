# 04_SCIENTIFIC_AQI_FRAMEWORK — Indian National Air Quality Index (NAQI) Standard
**Research Date:** November 24, 2026  
**Auditor:** Antigravity AI Meteorological Systems Engineering Team  
**Scientific Reference:** Central Pollution Control Board (CPCB), Ministry of Environment, Forest and Climate Change, Govt. of India (*National Air Quality Index Report, 2014–2015*).

---

## 1. Indian National AQI Categories & Color Palette

The Indian CPCB NAQI categorizes ambient air quality into six distinct bands, each associated with specific public health advisory criteria:

| Category | AQI Range | Hex Color | RGB Color | General Health Impact Advisory |
| :--- | :--- | :--- | :--- | :--- |
| **Good** | `0 – 50` | `#00b050` | `rgb(0, 176, 80)` | Minimal impact. Optimal air quality for all age groups. |
| **Satisfactory** | `51 – 100` | `#92d050` | `rgb(146, 208, 80)` | Minor breathing discomfort to sensitive people. |
| **Moderate** | `101 – 200` | `#ffff00` | `rgb(255, 255, 0)` | Breathing discomfort to people with lungs, asthma, and heart diseases. |
| **Poor** | `201 – 300` | `#ff9900` | `rgb(255, 153, 0)` | Breathing discomfort to most people on prolonged exposure. |
| **Very Poor** | `301 – 400` | `#ff0000` | `rgb(255, 0, 0)` | Respiratory illness on prolonged exposure. Pronounced effect on vulnerable groups. |
| **Severe** | `401 – 500` | `#c00000` | `rgb(192, 0, 0)` | Affects healthy people and seriously impacts those with existing diseases. |
| **Severe+ (Hazardous)** | `500+` | `#7030a0` | `rgb(112, 48, 160)` | Emergency health warning; entire population likely to be severely affected. |

---

## 2. CPCB Pollutant Breakpoint Table

Sub-index breakpoints for the 8 officially monitored criteria pollutants:

| AQI Band | PM10 (24h) $\mu g/m^3$ | PM2.5 (24h) $\mu g/m^3$ | NO2 (24h) $\mu g/m^3$ | O3 (8h) $\mu g/m^3$ | CO (8h) $mg/m^3$ | SO2 (24h) $\mu g/m^3$ | NH3 (24h) $\mu g/m^3$ | Pb (24h) $\mu g/m^3$ |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Good (0–50)** | 0 – 50 | 0 – 30 | 0 – 40 | 0 – 50 | 0.0 – 1.0 | 0 – 40 | 0 – 200 | 0.0 – 0.5 |
| **Satisfactory (51–100)** | 51 – 100 | 31 – 60 | 41 – 80 | 51 – 100 | 1.1 – 2.0 | 41 – 80 | 201 – 400 | 0.5 – 1.0 |
| **Moderate (101–200)** | 101 – 250 | 61 – 90 | 81 – 180 | 101 – 168 | 2.1 – 10.0 | 81 – 380 | 401 – 800 | 1.1 – 2.0 |
| **Poor (201–300)** | 251 – 350 | 91 – 120 | 181 – 280 | 169 – 208 | 10.1 – 17.0 | 381 – 800 | 801 – 1200 | 2.1 – 3.0 |
| **Very Poor (301–400)** | 351 – 430 | 121 – 250 | 281 – 400 | 209 – 748 | 17.1 – 34.0 | 801 – 1600 | 1201 – 1800 | 3.1 – 3.5 |
| **Severe (401–500)** | 430+ | 250+ | 400+ | 748+ | 34.0+ | 1600+ | 1800+ | 3.5+ |

---

## 3. Mathematical Sub-Index & Overall AQI Calculation

### A. Sub-Index Linear Interpolation Formula
For any pollutant concentration $C_p$, the sub-index $I_p$ is calculated as:

$$I_p = \frac{I_{HI} - I_{LO}}{B_{HI} - B_{LO}} \times (C_p - B_{LO}) + I_{LO}$$

Where:
- $C_p$ = Monitored pollutant concentration
- $B_{HI}$ = Breakpoint concentration greater than or equal to $C_p$
- $B_{LO}$ = Breakpoint concentration less than or equal to $C_p$
- $I_{HI}$ = AQI sub-index value corresponding to $B_{HI}$
- $I_{LO}$ = AQI sub-index value corresponding to $B_{LO}$

### B. CPCB Minimum Data Criteria Rule
1. To declare an official station AQI, **data for at least three pollutants must be available**.
2. Out of the three, **one pollutant MUST be either $PM_{10}$ or $PM_{2.5}$**.
3. If this condition is not fulfilled, the AQI is classified as `INSUFFICIENT_DATA`.

### C. Dominant Pollutant Determination
The overall station or grid AQI is the maximum of all valid sub-indices:

$$\text{AQI}_{\text{overall}} = \max\left(I_{PM2.5}, I_{PM10}, I_{NO2}, I_{SO2}, I_{CO}, I_{O3}, I_{NH3}\right)$$

The specific pollutant whose sub-index equals $\text{AQI}_{\text{overall}}$ is designated as the **"Dominant Pollutant"** (or Primary Pollutant).

---

## 4. International Scale Disambiguation (Avoiding Misleading Data)

| Scale | Authority | PM2.5 "Good" Range | PM2.5 "Severe/Hazardous" | Formula Difference |
| :--- | :--- | :--- | :--- | :--- |
| **Indian CPCB AQI** | CPCB / MoEFCC | `0 – 30 µg/m³` | `> 250 µg/m³` | Tuned to tropical Indian subcontinent baseline pollution conditions. |
| **US EPA AQI** | US Environmental Protection Agency | `0 – 12.0 µg/m³` | `> 250.4 µg/m³` | Significantly stricter low-end breakpoints; 50 US AQI is only 12 µg/m³. |
| **European EAQI** | European Environment Agency | `0 – 10.0 µg/m³` | `> 75.0 µg/m³` | 5 discrete categories; 50 EAQI represents heavy European smog. |

> [!IMPORTANT]
> The WeatherX system must **never display US EPA AQI or European EAQI as "Indian AQI"**. When using Open-Meteo or CAMS raw concentrations, the system will apply the official CPCB mathematical breakpoint equations above to derive true Indian NAQI values.
