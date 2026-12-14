"""
Namaa — build frontend/public/data/namaa.db (SQLite, loaded in the browser by sql.js) and
frontend/src/generated/standards.json (single source of truth for UI thresholds).

Tables
  meta, standards, lab_reference           — regulatory limits + Namaa laboratory ratios
  climate_arar_daily      (REAL, 731 rows)  — Open-Meteo ERA5 reanalysis, Arar
  water_samples_real      (REAL, 3,543)     — harmonised Liu/Yang/Moreno-Merino groundwater analyses
  soil_moisture_real      (REAL, 5,328)     — EcoIrrigate capacitive probe, hourly means + Arar rescale
  sensor_stream           (REAL-DERIVED)    — 60-day hourly plant+field stream built from the real tables
  irrigation_log          (computed)        — daily FAO-56 allocation per plot over the stream period
  users                   (RBAC demo)       — salted SHA-256 credentials
  model_registry                            — trained model summary
"""
import hashlib, json, math, os, sqlite3
import numpy as np
import pandas as pd
import physics as P
from namaa_config import (SOURCES, IRRIGATION_LIMITS, PROCESS_REUSE_LIMITS, FAO29_TABLE1, FAO29_TABLE2_USUAL_RANGE,
                          FAO29_INFILTRATION, MEWA_TABLE, MINING, FLOCCULANTS, FLAXSEED, SITE, SOIL, DRIP, CROPS, PLOTS,
                          CLASSES, ENGINE1_FEATURES, ENGINE2_FEATURES, RAW_WATER_NA, RANDOM_SEED)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
PROC = os.path.join(ROOT, "data", "processed")
DB = os.path.join(ROOT, "frontend", "public", "data", "namaa.db")
GEN = os.path.join(ROOT, "frontend", "src", "generated")
rng = np.random.default_rng(RANDOM_SEED + 7)


def hash_pw(salt, pw):
    return hashlib.sha256((salt + ":" + pw).encode()).hexdigest()


def standards_json():
    return {"sources": SOURCES, "irrigation": IRRIGATION_LIMITS, "process": PROCESS_REUSE_LIMITS,
            "fao29_table1": FAO29_TABLE1, "fao29_table2": FAO29_TABLE2_USUAL_RANGE, "fao29_infiltration": FAO29_INFILTRATION,
            "mewa": MEWA_TABLE, "mining": MINING, "flocculants": FLOCCULANTS, "flaxseed": FLAXSEED, "site": SITE,
            "soil": SOIL, "drip": DRIP, "crops": {str(k): v for k, v in CROPS.items()}, "plots": PLOTS, "classes": CLASSES,
            "engine1_features": ENGINE1_FEATURES, "engine2_features": ENGINE2_FEATURES, "raw_water_na": RAW_WATER_NA}


def build_stream(clim, water, soil):
    """60 days × 24 h. Plant water = real low-salinity source samples treated per an operating schedule with
    scripted disturbance episodes; climate = real Arar days; soil = real probe dynamics rescaled."""
    start = pd.Timestamp("2024-10-15")
    days = 60
    yang = water[water.dataset == "yang_2020"].reset_index(drop=True)
    yang = yang[P.ec_from_cations(yang.na, yang.ca, yang.mg, yang.k) < 1.2].reset_index(drop=True)
    sm1 = soil[soil.farm == "Kolkata_Farm_1"].theta_arar_pct.values
    sm2 = soil[soil.farm == "Kolkata_Farm_2"].theta_arar_pct.values
    rows = []
    for h in range(days * 24):
        ts = start + pd.Timedelta(hours=h)
        d = clim[clim.date == ts.strftime("%Y-%m-%d")].iloc[0]
        day = h // 24
        hour = ts.hour
        # operating schedule
        if 20 <= day < 26:
            floc, dose, episode = "MF5250", 60.0, "MF5250_COMPARISON"
        elif 40 <= day < 45:
            floc, dose, episode = "F2", 850.0, "F2_TRIAL"
        else:
            floc, dose, episode = "F1", 550.0, "NORMAL"
        src = yang.iloc[(h // 6) % len(yang)]
        flow = 50.0 + 6 * math.sin(2 * math.pi * hour / 24) + rng.normal(0, 1.2)
        t_in = 420 + rng.normal(0, 40)
        na_add = 0.0; ph_add = 0.0
        if day == 12 and 8 <= hour <= 20:
            episode = "SALINITY_SPIKE"; na_add = 650.0
        if day == 33 and 6 <= hour <= 14:
            episode = "TAILINGS_SURGE"; t_in *= 6; flow *= 1.6
        if day == 51 and 10 <= hour <= 15:
            episode = "PH_EXCURSION"; ph_add = -1.8
        dlt = P.flocculant_delta(floc)
        na = src.na + dlt["na"] + na_add; ca = src.ca + dlt["ca"]; mg = src.mg + dlt["mg"]; k = src.k + dlt["k"]
        ph = src.ph + dlt["ph"] + ph_add + rng.normal(0, 0.04)
        turb = t_in * (1 - P.turbidity_removal(floc, dose)) * (1 + rng.normal(0, 0.05))
        ec = P.ec_from_cations(na, ca, mg, k) * (1 + rng.normal(0, 0.01))
        tds = P.tds_from_ec(ec) * (1 + rng.normal(0, 0.015))
        # climate (real daily) + hourly air temperature for display
        ta = d.tmin_c + (d.tmax_c - d.tmin_c) * (0.5 + 0.5 * math.sin(2 * math.pi * (hour - 9) / 24))
        heat = 0.0
        if 27 <= day < 30:
            episode = "HEATWAVE" if episode == "NORMAL" else episode; heat = 6.0
        row = {"ts": ts.strftime("%Y-%m-%d %H:%M"), "episode": episode, "flocculant": floc, "dose_g_tds": dose,
               "flow_m3h": round(flow, 2), "feed_turbidity_ntu": round(t_in, 1),
               "na_mgL": round(na * (1 + rng.normal(0, 0.02)), 2), "ca_mgL": round(ca * (1 + rng.normal(0, 0.03)), 2),
               "mg_mgL": round(mg * (1 + rng.normal(0, 0.03)), 2), "k_mgL": round(k, 2), "ec_dSm": round(ec, 4),
               "tds_mgL": round(tds, 1), "ph": round(ph, 3), "turbidity_ntu": round(max(0.05, turb), 3),
               "air_temp_c": round(ta + heat, 2), "tmax_c": round(d.tmax_c + heat, 1), "tmin_c": round(d.tmin_c + 0.6 * heat, 1),
               "rh_mean_pct": d.rh_mean_pct, "u2_ms": round(d.u2, 3), "rs_mj_m2": d.rs_mj_m2, "rain_mm": d.precip_mm,
               "doy": int(ts.dayofyear)}
        for pid, series, lag in ((1, sm1, 0), (2, sm2, 0), (3, sm1, 977)):
            row[f"sm_p{pid}_pct"] = round(float(series[(h + lag) % len(series)]), 2)
        stress_p1 = 0.0
        if 36 <= day < 39:
            stress_p1 = 0.22
            if episode == "NORMAL":
                episode = "FLAX_WATER_STRESS"
            row["sm_p1_pct"] = round(max(10.0, row["sm_p1_pct"] - 4.0), 2)
        for p in PLOTS:
            das = (row["doy"] - p["planting_doy"]) % 365
            kc = P.kc_for_day(p["crop_id"], das)
            nd = P.ndvi_from_kc(kc, p["crop_id"]) - (stress_p1 if p["id"] == 1 else 0) + rng.normal(0, 0.01)
            row[f"ndvi_p{p['id']}"] = round(float(np.clip(nd, 0.05, 0.92)), 3)
        row["episode"] = episode
        row["provenance"] = "real-derived (Open-Meteo Arar + WQChartPy/Yang 2020 + EcoIrrigate) × Namaa lab ratios"
        rows.append(row)
    return pd.DataFrame(rows)


def irrigation_log(stream):
    daily = stream.groupby(stream.ts.str[:10]).agg({"tmax_c": "max", "tmin_c": "min", "rh_mean_pct": "mean", "u2_ms": "mean",
                                                    "rs_mj_m2": "mean", "rain_mm": "max", "doy": "first",
                                                    "sm_p1_pct": "mean", "sm_p2_pct": "mean", "sm_p3_pct": "mean",
                                                    "ndvi_p1": "mean", "ndvi_p2": "mean", "ndvi_p3": "mean"}).reset_index()
    out = []
    for r in daily.itertuples():
        et0, ea = P.et0_pm(r.tmax_c, r.tmin_c, r.rh_mean_pct, r.u2_ms, r.rs_mj_m2, r.doy)
        for p in PLOTS:
            das = (r.doy - p["planting_doy"]) % 365
            kc = P.kc_for_day(p["crop_id"], das, r.u2_ms, P.rhmin_from(r.tmax_c, ea))
            req = P.irrigation_requirement(p["crop_id"], et0, kc, getattr(r, f"sm_p{p['id']}_pct"), getattr(r, f"ndvi_p{p['id']}"), r.rain_mm)
            vol = req["gross"] * p["area_m2"] / 1000
            out.append({"date": r.ts, "plot_id": p["id"], "crop": CROPS[p["crop_id"]]["key"], "priority": p["priority"],
                        "et0_mm": round(et0, 3), "kc": round(kc, 3), "etc_mm": round(req["etc"], 3), "depletion_mm": round(req["dr"], 2),
                        "gross_mm": round(req["gross"], 3), "volume_m3": round(vol, 3), "volume_l": round(vol * 1000, 1),
                        "duration_min": round(req["gross"] / DRIP["application_rate_mm_h"] * 60, 1)})
    return pd.DataFrame(out)


def main():
    os.makedirs(os.path.dirname(DB), exist_ok=True); os.makedirs(GEN, exist_ok=True)
    if os.path.exists(DB):
        os.remove(DB)
    clim = pd.read_csv(os.path.join(RAW, "open_meteo_arar_daily_2023_2024.csv"))
    clim["u2"] = clim.wind10_ms.apply(P.u2_from_u10)
    clim["doy"] = pd.to_datetime(clim.date).dt.dayofyear
    clim["et0_namaa_mm"] = [round(P.et0_pm(r.tmax_c, r.tmin_c, r.rh_mean_pct, r.u2, r.rs_mj_m2, r.doy)[0], 3) for r in clim.itertuples()]
    water = pd.read_csv(os.path.join(PROC, "real_water_harmonised.csv"))
    water["ec_dSm"] = P.ec_from_cations(water.na, water.ca, water.mg, water.k).round(4)
    water["sar"] = P.sar(water.na, water.ca, water.mg).round(3)
    eco = pd.read_csv(os.path.join(RAW, "ecoirrigate_kolkata_unified_dataset.csv"),
                      usecols=["Timestamp", "Farm_ID", "Volumetric_Moisture_Pct", "Raw_Capacitive_ADC", "Atm_Temperature_C"])
    eco["hour"] = eco.Timestamp.str[:13]
    soil = eco.groupby(["Farm_ID", "hour"]).agg(vwc_pct=("Volumetric_Moisture_Pct", "mean"), adc=("Raw_Capacitive_ADC", "mean"),
                                               air_c=("Atm_Temperature_C", "mean")).reset_index().rename(columns={"Farm_ID": "farm"})
    v = eco.Volumetric_Moisture_Pct.values
    lo, hi = np.quantile(v, 0.005), np.quantile(v, 0.995)
    soil["theta_arar_pct"] = (12.0 + (soil.vwc_pct.clip(lo, hi) - lo) / (hi - lo) * 14.0).round(3)
    # ADC -> VWC calibration (least squares on the REAL probe data) for the IoT hub
    A = np.vstack([eco.Raw_Capacitive_ADC.values, np.ones(len(eco))]).T
    slope, intercept = np.linalg.lstsq(A, eco.Volumetric_Moisture_Pct.values, rcond=None)[0]
    pred = A @ np.array([slope, intercept])
    cal_r2 = 1 - ((eco.Volumetric_Moisture_Pct - pred) ** 2).sum() / ((eco.Volumetric_Moisture_Pct - eco.Volumetric_Moisture_Pct.mean()) ** 2).sum()

    stream = build_stream(clim, water, soil)
    irr = irrigation_log(stream)
    con = sqlite3.connect(DB)
    metrics = json.load(open(os.path.join(GEN, "metrics.json")))
    meta = {"project": "Namaa (نماء) — Bio-flocculants & Smart Irrigation", "author": "Fajr Atif Alanazi",
            "institution": "Northern Border University — Industrial Engineering Dept. & Mining Research Center",
            "supervisor": "Dr. Mouna Ettoumi", "db_version": "1.0.0", "built_utc": pd.Timestamp.now("UTC").isoformat(),
            "provenance_note": "Tables suffixed _real hold unmodified public data; sensor_stream is derived from them with Namaa lab ratios; nothing in this database is a field measurement from a Namaa site."}
    pd.DataFrame(list(meta.items()), columns=["key", "value"]).to_sql("meta", con, index=False)
    std_rows = []
    for k, v in IRRIGATION_LIMITS.items():
        std_rows.append({"gate": "IRRIGATION", "param": k, "value": v["value"], "source": v["source"]})
    for k, v in PROCESS_REUSE_LIMITS.items():
        std_rows.append({"gate": "MINING_REUSE", "param": k, "value": v["value"], "source": v["source"]})
    pd.DataFrame(std_rows).to_sql("standards", con, index=False)
    lab = []
    lab.append({"material": "RAW", "dose_g_tds": None, "recovery_pct": None, "na_mgL": RAW_WATER_NA, "biodegradable_pct": None, "source": "NAMAA_LAB"})
    for key, f in FLOCCULANTS.items():
        lab.append({"material": key, "dose_g_tds": f"{f['dose_min']:.0f}-{f['dose_max']:.0f}" if f["dose_min"] != f["dose_max"] else f"{f['dose_opt']:.0f}",
                    "recovery_pct": f"{f['recovery_min']:.0f}-{f['recovery_max']:.0f}" if f["recovery_min"] != f["recovery_max"] else f"{f['recovery_min']:.0f}",
                    "na_mgL": f["na_mgL"], "biodegradable_pct": f["biodegradable_pct"], "source": "NAMAA_LAB"})
    pd.DataFrame(lab).to_sql("lab_reference", con, index=False)
    clim.drop(columns=["u2"]).assign(u2_ms=clim.u2.round(3)).to_sql("climate_arar_daily", con, index=False)
    water[["real_id", "dataset", "na", "ca", "mg", "k", "ph", "ph_imputed", "ec_dSm", "sar"]].to_sql("water_samples_real", con, index=False)
    soil.round(3).to_sql("soil_moisture_real", con, index=False)
    stream.insert(0, "id", np.arange(1, len(stream) + 1))
    stream.to_sql("sensor_stream", con, index=False)
    irr.to_sql("irrigation_log", con, index=False)
    users = []
    for u, role, pw, name in (("operator", "OPERATOR", "Namaa@Op2026", "Shift Operator"),
                              ("engineer", "ENGINEER", "Namaa@Eng2026", "Process Engineer"),
                              ("admin", "ADMIN", "Namaa@Admin2026", "System Administrator")):
        salt = hashlib.sha256((u + "namaa").encode()).hexdigest()[:16]
        users.append({"username": u, "role": role, "salt": salt, "pw_sha256": hash_pw(salt, pw), "display_name": name})
    pd.DataFrame(users).to_sql("users", con, index=False)
    pd.DataFrame([{"engine": "engine1", "algo": metrics["engine1"]["winner"], "metric": "test_accuracy", "value": metrics["engine1"]["test"]["accuracy"]},
                  {"engine": "engine2", "algo": metrics["engine2"]["winner"], "metric": "test_r2", "value": metrics["engine2"]["test"]["r2"]}]).to_sql("model_registry", con, index=False)
    con.execute("CREATE INDEX ix_stream_ts ON sensor_stream(ts)")
    con.execute("CREATE INDEX ix_irr ON irrigation_log(date, plot_id)")
    con.commit(); con.execute("VACUUM"); con.close()
    std = standards_json()
    std["soil_probe_calibration"] = {"slope": float(slope), "intercept": float(intercept), "r2": float(cal_r2),
                                     "source": "least squares on 21,312 real EcoIrrigate readings (VWC % = slope·ADC + intercept)"}
    with open(os.path.join(GEN, "standards.json"), "w", encoding="utf-8") as f:
        json.dump(std, f, ensure_ascii=False, indent=1)
    print("db bytes", os.path.getsize(DB), "stream", stream.shape, "episodes", stream.episode.value_counts().to_dict())
    print("probe cal", slope, intercept, cal_r2)


if __name__ == "__main__":
    main()
