"""
Namaa — fuse REAL external data with Namaa lab ratios and MEWA/FAO-29 rules into the two training sets.

Engine 1 (water-quality gate):
  * 3,686 REAL groundwater analyses (Liu 2021, Yang 2020, Moreno Merino 2021) act as the source / make-up
    water chemistry entering the Namaa thickener.
  * Each real sample is passed through Namaa treatment scenarios (F1, F2, MF5250 at lab dose ranges):
    Na increment from the lab (36.78 -> 362.26 mg/L for MF5250), turbidity from the lab-calibrated
    dose-response, sensor noise per datasheet accuracy. Labels = MEWA ∩ FAO-29 rule set.
Engine 2 (irrigation volume):
  * 731 REAL Arar days (Open-Meteo ERA5 reanalysis) — Tmax, Tmin, RH, wind, Rs, rain.
  * REAL capacitive soil-moisture readings (EcoIrrigate) rescaled to the assumed Arar sandy-loam FC/WP.
  * FAO-56 Kc curves for the three plots; NDVI from Kc + water-stress (assumption).
  * Target = FAO-56 water-balance gross drip depth (physics.irrigation_requirement).
Outputs: data/processed/engine1_dataset.csv, engine2_dataset.csv (+ group ids for leakage-free splits).
"""
import os
import numpy as np
import pandas as pd
import physics as P
from namaa_config import FLOCCULANTS, CROPS, PLOTS, SOIL, RANDOM_SEED

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
OUT = os.path.join(ROOT, "data", "processed")
rng = np.random.default_rng(RANDOM_SEED)


# ------------------------------------------------------------------ real water chemistry
def load_real_water():
    liu = pd.read_csv(os.path.join(RAW, "wq_liu_2021.csv"))
    yang = pd.read_csv(os.path.join(RAW, "wq_yang_2020.csv"))
    mor = pd.read_csv(os.path.join(RAW, "wq_moreno_merino_2021.csv"))
    frames = []
    for name, d in (("liu_2021", liu), ("yang_2020", yang), ("moreno_merino_2021", mor)):
        f = pd.DataFrame({
            "na": pd.to_numeric(d["Na"], errors="coerce"),
            "ca": pd.to_numeric(d["Ca"], errors="coerce"),
            "mg": pd.to_numeric(d["Mg"], errors="coerce"),
            "k": pd.to_numeric(d["K"], errors="coerce") if "K" in d else np.nan,
            "ph": pd.to_numeric(d["pH"], errors="coerce") if "pH" in d else np.nan,
        })
        f["dataset"] = name
        frames.append(f)
    w = pd.concat(frames, ignore_index=True)
    w = w.dropna(subset=["na", "ca", "mg"])
    w = w[(w.na >= 0) & (w.ca > 0) & (w.mg >= 0)]
    w["k"] = w["k"].fillna(w["k"].median())
    w["ph_imputed"] = w["ph"].isna()
    known_ph = w.loc[~w.ph_imputed, "ph"].values
    w.loc[w.ph_imputed, "ph"] = rng.choice(known_ph, size=int(w.ph_imputed.sum()))  # empirical-distribution imputation
    w = w.reset_index(drop=True)
    w["real_id"] = np.arange(len(w))
    return w


def engine1(real, per_sample=8):
    rows = []
    flocs = ["F1", "F2", "MF5250"]
    probs = [0.45, 0.25, 0.30]
    for r in real.itertuples():
        for _ in range(per_sample):
            floc = rng.choice(flocs, p=probs)
            f = FLOCCULANTS[floc]
            u = rng.random()
            if u < 0.70:
                dose = rng.uniform(f["dose_min"], f["dose_max"])
            elif u < 0.90:
                dose = rng.uniform(0.15 * f["dose_min"], f["dose_min"])  # under-dosing
            else:
                dose = rng.uniform(f["dose_max"], 1.3 * f["dose_max"])    # over-dosing
            t_in = rng.uniform(150, 900)
            turb = t_in * (1 - P.turbidity_removal(floc, dose))
            if rng.random() < 0.08:  # flow surge / short-circuit disturbance
                turb *= rng.uniform(3, 15)
            dlt = P.flocculant_delta(floc)
            na = max(0.0, r.na + dlt["na"]); ca = max(0.5, r.ca + dlt["ca"])
            mg = max(0.0, r.mg + dlt["mg"]); k = max(0.0, r.k + dlt["k"])
            ph = r.ph + dlt["ph"]
            if rng.random() < 0.08:
                ph += rng.choice([-1, 1]) * rng.uniform(0.8, 2.5)  # acid / caustic excursion
            # sensor noise (datasheet-order accuracies: ISE ±3-5 %, EC ±1 %FS, pH ±0.15, turbidity ±5 %FS)
            na_m = na * (1 + rng.normal(0, 0.03)); ca_m = ca * (1 + rng.normal(0, 0.04)); mg_m = mg * (1 + rng.normal(0, 0.04))
            ec_m = P.ec_from_cations(na, ca, mg, k) * (1 + rng.normal(0, 0.015))
            tds_m = P.tds_from_ec(ec_m) * (1 + rng.normal(0, 0.02))
            ph_m = ph + rng.normal(0, 0.05)
            turb_m = max(0.05, turb * (1 + rng.normal(0, 0.04)) + rng.normal(0, 0.1))
            label = P.gate_label(na_m, ca_m, mg_m, ec_m, tds_m, ph_m, turb_m)
            rows.append((r.real_id, r.dataset, floc, dose, t_in, na_m, ca_m, mg_m, ec_m, tds_m, ph_m, turb_m, label))
    df = pd.DataFrame(rows, columns=["real_id", "dataset", "flocculant", "dose_g_tds", "feed_turbidity_ntu", "na_mgL",
                                     "ca_mgL", "mg_mgL", "ec_dSm", "tds_mgL", "ph", "turbidity_ntu", "label"])
    return add_e1_features(df)


def add_e1_features(df):
    df["sar"] = P.sar(df.na_mgL, df.ca_mgL, df.mg_mgL)
    df["na_meq"] = df.na_mgL / P.EQ["na"]
    df["camg_meq"] = df.ca_mgL / P.EQ["ca"] + df.mg_mgL / P.EQ["mg"]
    df["tds_ec_ratio"] = df.tds_mgL / df.ec_dSm.clip(lower=1e-3)
    m = P.margins(df.turbidity_ntu.values, df.ph.values, df.tds_mgL.values, df.ec_dSm.values, df.sar.values)
    for k, v in m.items():
        df[k] = v
    return df


# ------------------------------------------------------------------ real climate + soil moisture
def load_climate():
    c = pd.read_csv(os.path.join(RAW, "open_meteo_arar_daily_2023_2024.csv"))
    c["doy"] = pd.to_datetime(c.date).dt.dayofyear
    c["u2"] = c.wind10_ms.apply(P.u2_from_u10)
    return c


def load_soil_moisture():
    s = pd.read_csv(os.path.join(RAW, "ecoirrigate_kolkata_unified_dataset.csv"), usecols=["Timestamp", "Farm_ID", "Volumetric_Moisture_Pct"])
    v = s.Volumetric_Moisture_Pct.values
    lo, hi = np.quantile(v, 0.005), np.quantile(v, 0.995)
    # linear rescale of the real distribution onto Arar sandy-loam range [12 %, 26 %] (ASSUMPTION)
    s["theta_arar_pct"] = 12.0 + (np.clip(v, lo, hi) - lo) / (hi - lo) * 14.0
    return s


def engine2(clim, soil, per_day_crop=12):
    rows = []
    theta_pool = soil.theta_arar_pct.values
    for day in clim.itertuples():
        for crop_id in (0, 1, 2):
            plot = next(p for p in PLOTS if p["crop_id"] == crop_id)
            for j in range(per_day_crop):
                tmax, tmin, rh, u2, rs, rain = day.tmax_c, day.tmin_c, day.rh_mean_pct, day.u2, day.rs_mj_m2, day.precip_mm
                augmented = False
                if rng.random() < 0.12:  # heatwave augmentation for simulator coverage
                    s = rng.uniform(2, 6); tmax += s; tmin += 0.6 * s; rh = max(5, rh * 0.8); augmented = True
                if j < per_day_crop // 2:
                    das = (day.doy - plot["planting_doy"]) % 365
                else:
                    das = int(rng.integers(0, sum(CROPS[crop_id]["stages"])))
                et0, ea = P.et0_pm(tmax, tmin, rh, u2, rs, day.doy)
                kc = P.kc_for_day(crop_id, das, u2, P.rhmin_from(tmax, ea))
                theta = float(rng.choice(theta_pool)) + rng.normal(0, 0.3)
                c = CROPS[crop_id]
                taw = 1000 * (SOIL["theta_fc"] - SOIL["theta_wp"]) * c["zr_m"]
                dr = max(0, min(taw, 1000 * (SOIL["theta_fc"] - theta / 100) * c["zr_m"]))
                ndvi = P.ndvi_from_kc(kc, crop_id) * (1 - 0.35 * max(0, dr / taw - c["p"]) / (1 - c["p"]))
                if rng.random() < 0.10:
                    ndvi -= rng.uniform(0.08, 0.3)  # pest / disease / heat-scorch anomaly
                ndvi = float(np.clip(ndvi + rng.normal(0, 0.02), 0.05, 0.92))
                req = P.irrigation_requirement(crop_id, et0, kc, theta, ndvi, rain)
                rows.append((day.date, crop_id, augmented, tmax, tmin, rh, u2, rs, day.doy, rain, kc, theta, ndvi,
                             et0, req["etc"], et0 * (1 - ndvi), req["dr"], req["raw"], req["gross"]))
    return pd.DataFrame(rows, columns=["date", "crop_id", "heat_augmented", "tmax", "tmin", "rh_mean", "u2", "rs", "doy",
                                       "rain_mm", "kc", "soil_moisture_pct", "ndvi", "et0", "etc", "stress_idx",
                                       "depletion_mm", "raw_mm", "gross_mm"])


def main():
    os.makedirs(OUT, exist_ok=True)
    real = load_real_water()
    real.to_csv(os.path.join(OUT, "real_water_harmonised.csv"), index=False)
    e1 = engine1(real)
    e1.to_csv(os.path.join(OUT, "engine1_dataset.csv"), index=False)
    clim = load_climate()
    soil = load_soil_moisture()
    e2 = engine2(clim, soil)
    e2.to_csv(os.path.join(OUT, "engine2_dataset.csv"), index=False)
    print("real water samples:", len(real), "pH imputed:", int(real.ph_imputed.sum()))
    print("engine1:", e1.shape, e1.label.value_counts().sort_index().to_dict())
    print("engine2:", e2.shape, e2.gross_mm.describe().round(2).to_dict())


if __name__ == "__main__":
    main()
