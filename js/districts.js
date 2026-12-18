// ---------- District data ----------
const districtsData = [
  { id: 1, name: "ARARIA", hindi: "अररिया", email: "" },
  { id: 2, name: "ARWAL", hindi: "अरवल", email: "" },
  {
    id: 3,
    name: "AURANGABAD",
    hindi: "औरंगाबाद",
    email: "",
  },
  { id: 4, name: "BANKA", hindi: "बांका", email: "" },
  {
    id: 5,
    name: "BEGUSARAI",
    hindi: "बेगूसराय",
    email: "",
  },
  { id: 6, name: "BHABUA", hindi: "भभुआ", email: "" },
  {
    id: 7,
    name: "BHAGALPUR",
    hindi: "भागलपुर",
    email: "",
  },
  { id: 8, name: "BHOJPUR", hindi: "भोजपुर", email: "" },
  { id: 9, name: "BUXAR", hindi: "बक्सर", email: "" },
  {
    id: 10,
    name: "DARBHANGA",
    hindi: "दरभंगा",
    email: "",
  },
  {
    id: 11,
    name: "EAST CHAMPARAN",
    hindi: "पूर्वी चंपारण",
    email: "",
  },
  { id: 12, name: "GAYA", hindi: "गया", email: "" },
  {
    id: 13,
    name: "GOPALGANJ",
    hindi: "गोपालगंज",
    email: "",
  },
  {
    id: 14,
    name: "JAHANABAD",
    hindi: "जहानाबाद",
    email: "",
  },
  { id: 15, name: "JAMUI", hindi: "जमुई", email: "" },
  { id: 16, name: "KATIHAR", hindi: "कटिहार", email: "" },
  {
    id: 17,
    name: "KHAGARIA",
    hindi: "खगड़िया",
    email: "",
  },
  {
    id: 18,
    name: "KISHANGANJ",
    hindi: "किशनगंज",
    email: "",
  },
  {
    id: 19,
    name: "LAKHISARAI",
    hindi: "लखीसराय",
    email: "",
  },
  {
    id: 20,
    name: "MADHEPURA",
    hindi: "मधेपुरा",
    email: "",
  },
  {
    id: 21,
    name: "MADHUBANI",
    hindi: "मधुबनी",
    email: "",
  },
  { id: 22, name: "MONGHYR", hindi: "मुंगेर", email: "" },
  {
    id: 23,
    name: "MUZAFFARPUR",
    hindi: "मुजफ्फरपुर",
    email: "",
  },
  { id: 24, name: "NALANDA", hindi: "नालंदा", email: "" },
  { id: 25, name: "NAWADA", hindi: "नवादा", email: "" },
  {
    id: 26,
    name: "PATNA",
    hindi: "पटना",
    email: "",
  },
  { id: 27, name: "PURNEA", hindi: "पूर्णिया", email: "" },
  { id: 28, name: "ROHTAS", hindi: "रोहतास", email: "" },
  { id: 29, name: "SAHARSA", hindi: "सहरसा", email: "" },
  {
    id: 30,
    name: "SAMASTIPUR",
    hindi: "समस्तीपुर",
    email: "",
  },
  { id: 31, name: "SARAN", hindi: "सारण", email: "" },
  {
    id: 32,
    name: "SHEIKHPURA",
    hindi: "शेखपुरा",
    email: "",
  },
  { id: 33, name: "SHEOHAR", hindi: "शिवहर", email: "" },
  {
    id: 34,
    name: "SITAMARHI",
    hindi: "सीतामढ़ी",
    email: "",
  },
  { id: 35, name: "SIWAN", hindi: "सिवान", email: "" },
  { id: 36, name: "SUPAUL", hindi: "सुपौल", email: "" },
  {
    id: 37,
    name: "VAISHALI",
    hindi: "वैशाली",
    email: "",
  },
  {
    id: 38,
    name: "WEST CHAMPARAN",
    hindi: "पश्चिमी चंपारण",
    email: "",
  },
];

// ---------- Regional groups ----------
const subRegionDistricts = {
  nw: [38, 11, 13, 35, 31],
  nc: [23, 37, 34, 33, 10, 30, 21],
  ne: [36, 1, 18, 27, 16, 20, 29],
  sw: [28, 6, 8, 9, 2, 3],
  sc: [26, 24, 14, 25, 12, 19, 32, 5],
  se: [15, 22, 4, 17, 7],
  fh: [38, 11, 33, 34, 21, 36, 1, 18],
};

const regionalGroups = {
  foothill: {
    name: "उत्तर बिहार के तराई से सटे जिले",
    english: "North Bihar Foothill Districts",
    districts: subRegionDistricts.fh,
  },
  northern: {
    name: "उत्तरी बिहार",
    english: "Northern Region",
    districts: [
      ...subRegionDistricts.nw,
      ...subRegionDistricts.nc,
      ...subRegionDistricts.ne,
    ].sort((a, b) => a - b),
  },
  southern: {
    name: "दक्षिणी बिहार",
    english: "Southern Region",
    districts: [
      ...subRegionDistricts.sw,
      ...subRegionDistricts.sc,
      ...subRegionDistricts.se,
    ].sort((a, b) => a - b),
  },
  "north-west": {
    name: "उत्तर-पश्चिम क्षेत्र",
    english: "North-West Region",
    districts: subRegionDistricts.nw,
  },
  "north-central": {
    name: "उत्तर-मध्य क्षेत्र",
    english: "North-Central Region",
    districts: subRegionDistricts.nc,
  },
  "north-east": {
    name: "उत्तर-पूर्व क्षेत्र",
    english: "North-East Region",
    districts: subRegionDistricts.ne,
  },
  "south-west": {
    name: "दक्षिण-पश्चिम क्षेत्र",
    english: "South-West Region",
    districts: subRegionDistricts.sw,
  },
  "south-central": {
    name: "दक्षिण-मध्य क्षेत्र",
    english: "South-Central Region",
    districts: subRegionDistricts.sc,
  },
  "south-east": {
    name: "दक्षिण-पूर्व क्षेत्र",
    english: "South-East Region",
    districts: subRegionDistricts.se,
  },
};

// ---------- Utility ----------
function getDistrictNameById(id) {
  const d = districtsData.find((x) => x.id === parseInt(id));
  return d ? { name: d.name, hindi: d.hindi } : null;
}

// ---------- Dynamic Email Loading ----------
function parseCSVRow(str) {
  const result = [];
  let inQuotes = false;
  let currentWord = [];
  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (char === '"') {
      if (inQuotes && str[i + 1] === '"') {
        currentWord.push('"');
        i++; // skip escaped quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(currentWord.join('').trim());
      currentWord = [];
    } else {
      currentWord.push(char);
    }
  }
  result.push(currentWord.join('').trim());
  return result;
}

document.addEventListener("DOMContentLoaded", function () {
  fetch('DM eMail.csv')
    .then(response => response.text())
    .then(csvText => {
      const lines = csvText.split(/\r?\n/);
      for (let i = 1; i < lines.length; i++) { // Skip header
        if (!lines[i].trim()) continue;
        const cols = parseCSVRow(lines[i]);
        if (cols.length >= 3) {
          const districtName = cols[1];
          let emailRaw = cols[2];
          
          // Clean up double quotes added by Excel CSV export
          if (emailRaw.startsWith('"') && emailRaw.endsWith('"')) {
            emailRaw = emailRaw.slice(1, -1);
          }
          // Remove trailing ';' for defaultEmails if present
          if (emailRaw.endsWith(';')) {
            emailRaw = emailRaw.slice(0, -1);
          }
          // Remove extra wrapping quotes from defaultEmails
          if (emailRaw.startsWith('"') && emailRaw.endsWith('"')) {
            emailRaw = emailRaw.slice(1, -1);
          }

          if (districtName === "defaultEmails") {
            if (typeof defaultEmails !== 'undefined') {
              defaultEmails = emailRaw;
            }
          } else {
            let mappedName = districtName.toUpperCase();
            // Map CSV names to geojson/districtsData names
            if (mappedName === "KAIMUR") mappedName = "BHABUA";
            if (mappedName === "JEHANABAD") mappedName = "JAHANABAD";
            if (mappedName === "MUNGER") mappedName = "MONGHYR";
            if (mappedName === "PURNIA") mappedName = "PURNEA";

            const district = districtsData.find(d => d.name.toUpperCase() === mappedName);
            if (district) {
              district.email = emailRaw;
            } else {
              console.warn("District not found for email mapping:", districtName);
            }
          }
        }
      }
      console.log("Emails updated successfully from DM eMail.csv!");
    })
    .catch(err => console.error("Error loading DM eMail.csv:", err));
});
