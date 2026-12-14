"""
Namaa (نماء) — single source of truth for every constant used by the ML pipeline
and (via the exported standards.json) by the browser application.

Author: Fajr Atif Alanazi — Industrial Engineering Dept. & Mining Research Center,
Northern Border University, Arar, Saudi Arabia.

Every numeric value below carries a `source` key. Values marked
"assumption" are engineering/modelling assumptions of the Namaa team and are
NOT regulatory limits or published measurements; they are kept separate so the
UI can label them honestly.
"""

# ---------------------------------------------------------------------------
# 1. Regulatory thresholds (researched, Phase 0)
# ---------------------------------------------------------------------------
SOURCES = {
    "MEWA_2025": "MEWA — Update of Standards & Specifications for Treated Wastewater (2025 ed., ministerial decision 15138516, 10/7/1447H), Section 8 reuse table",
    "MWE_EXEC": "Ministry of Water & Electricity — Executive Regulations of the Law of Treated Sewage Water and its Reuse (Tables 2-5) — FAOLEX sau165261E",
    "FAO29": "FAO Irrigation & Drainage Paper 29 Rev.1 (Ayers & Westcot, 1985) — Table 1 & Table 2",
    "FAO56": "FAO Irrigation & Drainage Paper 56 (Allen et al., 1998) — Eq. 6, Tables 11, 12, 19, 22",
    "NAMAA_LAB": "Namaa / Mining Research Center NBU laboratory results (Ettoumi et al. 2025, 2026; team deliverable Nov 2026)",
    "ASSUMPTION": "Namaa engineering assumption (not a regulation, not a measurement) — replace with site data",
}

# Gate A = irrigation-grade water. Strictest intersection of MEWA and FAO-29
# "not severe" classes. MEWA reuse tables define pH, turbidity and TDS only;
# SAR / EC / Na limits therefore come from FAO-29.
IRRIGATION_LIMITS = {
    "ph_min": {"value": 6.5, "source": "MEWA_2025 (6.5-8.5) ∩ FAO29 normal range (6.5-8.4)"},
    "ph_max": {"value": 8.4, "source": "FAO29 normal range upper bound; MWE_EXEC 6-8.4"},
    "turbidity_max": {"value": 5.0, "source": "MEWA_2025 tertiary reuse; MWE_EXEC Tables 2-3 (5 NTU)"},
    "tds_max": {"value": 2000.0, "source": "FAO29 severe > 2000 mg/L (MWE_EXEC/MEWA allows 2500)"},
    "ec_max": {"value": 3.0, "source": "FAO29 salinity severe > 3.0 dS/m"},
    "sar_max": {"value": 9.0, "source": "FAO29 sodium (surface irrigation) severe > 9"},
}

# FAO-29 Table 1 — infiltration hazard: (SAR lower, SAR upper, EC 'none' above, EC 'severe' below)
FAO29_INFILTRATION = [
    (0.0, 3.0, 0.7, 0.2),
    (3.0, 6.0, 1.2, 0.3),
    (6.0, 12.0, 1.9, 0.5),
    (12.0, 20.0, 2.9, 1.3),
    (20.0, 40.0, 5.0, 2.9),
]

FAO29_TABLE1 = {
    "ec": {"unit": "dS/m", "none": "< 0.7", "slight": "0.7 – 3.0", "severe": "> 3.0"},
    "tds": {"unit": "mg/L", "none": "< 450", "slight": "450 – 2000", "severe": "> 2000"},
    "sar_surface": {"unit": "-", "none": "< 3", "slight": "3 – 9", "severe": "> 9"},
    "na_sprinkler": {"unit": "meq/L", "none": "< 3", "slight": "> 3", "severe": "—"},
    "cl_surface": {"unit": "meq/L", "none": "< 4", "slight": "4 – 10", "severe": "> 10"},
    "boron": {"unit": "mg/L", "none": "< 0.7", "slight": "0.7 – 3.0", "severe": "> 3.0"},
    "no3n": {"unit": "mg/L", "none": "< 5", "slight": "5 – 30", "severe": "> 30"},
    "ph": {"unit": "-", "none": "6.5 – 8.4 (normal range)", "slight": "", "severe": ""},
}
FAO29_TABLE2_USUAL_RANGE = {
    "ec": "0 – 3 dS/m", "tds": "0 – 2000 mg/L", "ca": "0 – 20 meq/L",
    "mg": "0 – 5 meq/L", "na": "0 – 40 meq/L", "sar": "0 – 15", "ph": "6.0 – 8.5",
}

MEWA_TABLE = {
    "MEWA_2025": {"ph": "6.5 – 8.5", "turbidity": "5 NTU (tertiary)", "tss": "10 mg/L monthly avg (tertiary); 40 (secondary)",
                   "bod5": "10 mg/L (tertiary); 40 (secondary)", "tds": "not specified", "sar": "not specified",
                   "na": "not specified", "ec": "not specified"},
    "MWE_EXEC": {"ph": "6 – 8.4", "turbidity": "5 NTU", "tss": "10 (tertiary) / 40 (secondary) mg/L",
                  "tds": "2500 mg/L (restricted & unrestricted irrigation)", "boron": "0.75 mg/L",
                  "sar": "not specified", "na": "not specified", "ec": "not specified"},
}

# Gate B = closed-loop mining process-water reuse envelope (ASSUMPTION).
PROCESS_REUSE_LIMITS = {
    "ph_min": {"value": 6.0, "source": "ASSUMPTION"},
    "ph_max": {"value": 9.0, "source": "ASSUMPTION"},
    "turbidity_max": {"value": 50.0, "source": "ASSUMPTION"},
    "tds_max": {"value": 5000.0, "source": "ASSUMPTION"},
}

CLASSES = ["IRRIGATION", "MINING_REUSE", "RECIRCULATE"]

# ---------------------------------------------------------------------------
# 2. Laboratory ratios (Namaa / Dr. Mouna Ettoumi)
# ---------------------------------------------------------------------------
MINING = {
    "phosphate_reserves_t": 2.7e9,
    "annual_production_t": 3.0e6,
    "global_reserve_share_pct": 7.0,
    "water_m3_per_t": 1.5,
    "annual_water_m3": 4.5e6,
}

RAW_WATER_NA = 36.78  # mg/L baseline (NAMAA_LAB)

FLOCCULANTS = {
    "F1": {
        "name_en": "F1 — Unpurified flaxseed bioflocculant", "name_ar": "F1 — مخثّر حيوي غير منقّى",
        "dose_min": 200.0, "dose_max": 900.0, "dose_opt": 550.0,
        "recovery_min": 78.0, "recovery_max": 84.0,
        "na_mgL": 35.00, "biodegradable_pct": 100.0, "toxicity": "none",
        # dose-response parameters (ASSUMPTION calibrated to lab endpoints)
        "rec_lo": 0.78, "rec_hi": 0.84, "rec_k": 130.0, "rec_dlow": 200.0, "rec_over": 0.00004, "rec_over_start": 700.0,
        "turb_emax": 0.995, "turb_e0": 0.80, "turb_k": 110.0,
        # Ca/Mg/K (ASSUMPTION — scaled from team's "~10x lower than chemical" statement)
        "ca_mgL": 42.0, "mg_mgL": 16.0, "k_mgL": 8.0, "ph": 7.6,
    },
    "F2": {
        "name_en": "F2 — Purified flaxseed bioflocculant", "name_ar": "F2 — مخثّر حيوي منقّى",
        "dose_min": 800.0, "dose_max": 900.0, "dose_opt": 850.0,
        "recovery_min": 78.0, "recovery_max": 78.0,
        "na_mgL": 36.00, "biodegradable_pct": 100.0, "toxicity": "none",
        "rec_lo": 0.70, "rec_hi": 0.78, "rec_k": 120.0, "rec_dlow": 600.0, "rec_over": 0.0, "rec_over_start": 900.0,
        "turb_emax": 0.993, "turb_e0": 0.75, "turb_k": 150.0,
        "ca_mgL": 38.0, "mg_mgL": 14.0, "k_mgL": 7.0, "ph": 7.5,
    },
    "MF5250": {
        "name_en": "MF5250 — Polyacrylamide (chemical)", "name_ar": "MF5250 — بولي أكريلاميد (كيميائي)",
        "dose_min": 40.0, "dose_max": 80.0, "dose_opt": 60.0,
        "recovery_min": 83.0, "recovery_max": 83.0,
        "na_mgL": 362.26, "biodegradable_pct": 0.0, "toxicity": "acrylamide monomer risk",
        "rec_lo": 0.70, "rec_hi": 0.83, "rec_k": 15.0, "rec_dlow": 20.0, "rec_over": 0.0, "rec_over_start": 80.0,
        "turb_emax": 0.996, "turb_e0": 0.70, "turb_k": 18.0,
        "ca_mgL": 420.0, "mg_mgL": 160.0, "k_mgL": 9.0, "ph": 7.9,
    },
}

FLAXSEED = {"carbohydrates_pct": 50.7, "oils_pct": 20.3, "proteins_pct": 17.2,
            "soak_ratio": "1:10", "soak_temp_c": 70, "soak_min": 60, "centrifuge_rpm": 4800,
            "f1_freeze_c": -50, "f1_freeze_days": 3, "grind_um": 20, "f2_ethanol_pct": 95, "f2_ethanol_h": 1}

# ---------------------------------------------------------------------------
# 3. Site, climate and agronomy (FAO-56 + Arar normals)
# ---------------------------------------------------------------------------
SITE = {"name": "Arar, Northern Borders", "lat_deg": 30.9753, "lon_deg": 41.0381, "elev_m": 548.0}

# Arar climate normals 1991-2020 (climate-zone.com; temps = station obs, RH/wind/sun = NASA POWER model)
# °F converted to °C at runtime. wind in mph (assumed 10 m), sun = h/day estimated.
ARAR_NORMALS = {
    "high_f": [61, 66, 75, 86, 96, 104, 108, 109, 103, 91, 74, 64],
    "low_f": [38, 42, 49, 59, 68, 75, 79, 79, 73, 63, 50, 41],
    "precip_in": [0.2, 0.2, 0.2, 0.2, 0.1, 0.0, 0.0, 0.0, 0.0, 0.2, 0.4, 0.2],
    "rh_pct": [54, 46, 36, 28, 21, 16, 16, 16, 19, 28, 44, 53],
    "wind_mph": [5.5, 6.0, 6.5, 6.6, 6.6, 6.7, 7.0, 5.8, 5.1, 5.2, 5.1, 5.1],
    "sun_h": [6.7, 7.4, 7.9, 8.1, 9.1, 12.7, 12.7, 12.0, 10.9, 8.6, 7.0, 6.7],
}

# Soil (FAO-56 Table 19, sandy loam mid-values) — ASSUMPTION of soil texture
SOIL = {"theta_fc": 0.23, "theta_wp": 0.10, "texture": "sandy loam (assumed)"}

DRIP = {"efficiency": 0.90, "max_gross_mm_day": 25.0, "application_rate_mm_h": 5.0, "start_time": "04:30",
        "deficit_recovery_fraction": 0.25}
# zr_m = managed drip wetted root-zone depth (ASSUMPTION; FAO-56 Table 22 max rooting: flax 1.0-1.5, wheat 1.0-1.5, date palm 1.5-2.5 m)

# Crops (FAO-56 Tables 11, 12, 22)
CROPS = {
    0: {"key": "flax", "name_en": "Flaxseed (Linum usitatissimum)", "name_ar": "الكتان",
        "kc_ini": 0.35, "kc_mid": 1.10, "kc_end": 0.25, "h_m": 1.2,
        "stages": [30, 40, 100, 50], "zr_m": 0.6, "p": 0.50, "ndvi_ref": 0.75},
    1: {"key": "wheat", "name_en": "Wheat / Barley", "name_ar": "القمح / الشعير",
        "kc_ini": 0.30, "kc_mid": 1.15, "kc_end": 0.30, "h_m": 1.0,
        "stages": [15, 25, 50, 30], "zr_m": 0.6, "p": 0.55, "ndvi_ref": 0.75},
    2: {"key": "date", "name_en": "Date palms / vegetables", "name_ar": "النخيل / الخضروات",
        "kc_ini": 0.90, "kc_mid": 0.95, "kc_end": 0.95, "h_m": 8.0,
        "stages": [140, 0, 165, 60], "zr_m": 1.0, "p": 0.50, "ndvi_ref": 0.60},
}

PLOTS = [
    {"id": 1, "crop_id": 0, "area_m2": 2000.0, "priority": 1, "planting_doy": 274},
    {"id": 2, "crop_id": 1, "area_m2": 3000.0, "priority": 2, "planting_doy": 280},
    {"id": 3, "crop_id": 2, "area_m2": 2500.0, "priority": 3, "planting_doy": 1},
]

ENGINE1_FEATURES = ["na_mgL", "ca_mgL", "mg_mgL", "ec_dSm", "tds_mgL", "ph", "turbidity_ntu",
                    "sar", "na_meq", "camg_meq", "tds_ec_ratio",
                    # regulatory-margin features (normalised distance to each MEWA / FAO-29 limit)
                    "m_turb_irr", "m_turb_proc", "m_ph_low", "m_ph_high", "m_ph_proc", "m_tds_irr", "m_tds_proc",
                    "m_ec", "m_sar", "m_infil"]
ENGINE1_DOMAIN_FEATURES = ["na_mgL", "ca_mgL", "mg_mgL", "ec_dSm", "tds_mgL", "ph", "turbidity_ntu",
                           "sar", "na_meq", "camg_meq", "tds_ec_ratio"]
ENGINE1_RAW_FEATURES = ["na_mgL", "ca_mgL", "mg_mgL", "ec_dSm", "tds_mgL", "ph", "turbidity_ntu"]
ENGINE2_FEATURES = ["tmax", "tmin", "rh_mean", "u2", "rs", "doy", "rain_mm", "crop_id", "kc",
                    "soil_moisture_pct", "ndvi", "et0", "etc", "stress_idx", "depletion_mm", "raw_mm"]
ENGINE2_RAW_FEATURES = ["tmax", "tmin", "rh_mean", "u2", "rs", "doy", "rain_mm", "crop_id", "kc",
                        "soil_moisture_pct", "ndvi"]

RANDOM_SEED = 2026
