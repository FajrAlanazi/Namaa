"""Namaa — fixtures proving TypeScript physics/inference == Python (used by frontend/scripts/parity-test.mjs)."""
import json, os
import numpy as np
import pandas as pd
import physics as P
from export_trees import predict_exported
from namaa_config import ENGINE1_FEATURES, ENGINE2_FEATURES

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rng = np.random.default_rng(11)
e1 = pd.read_csv(os.path.join(ROOT, "data", "processed", "engine1_dataset.csv")).sample(300, random_state=3)
e2 = pd.read_csv(os.path.join(ROOT, "data", "processed", "engine2_dataset.csv")).sample(300, random_state=3)
m1 = json.load(open(os.path.join(ROOT, "data", "processed", "engine1.plain.json")))
m2 = json.load(open(os.path.join(ROOT, "data", "processed", "engine2.plain.json")))
water = [{"na": r.na_mgL, "ca": r.ca_mgL, "mg": r.mg_mgL, "ec": r.ec_dSm, "tds": r.tds_mgL, "ph": r.ph, "turb": r.turbidity_ntu,
          "label": int(P.gate_label(r.na_mgL, r.ca_mgL, r.mg_mgL, r.ec_dSm, r.tds_mgL, r.ph, r.turbidity_ntu)),
          "features": [float(getattr(r, f)) for f in ENGINE1_FEATURES]} for r in e1.itertuples()]
p1 = predict_exported(m1, np.array([w["features"] for w in water]))
for w, p in zip(water, p1):
    w["probs"] = p.tolist()
climate = []
for _ in range(200):
    tmax = float(rng.uniform(5, 48)); tmin = tmax - float(rng.uniform(5, 18)); rh = float(rng.uniform(5, 90)); u2 = float(rng.uniform(0.3, 8)); rs = float(rng.uniform(4, 32)); doy = int(rng.integers(1, 366))
    crop = int(rng.integers(0, 3)); das = int(rng.integers(0, 400)); theta = float(rng.uniform(8, 30)); ndvi = float(rng.uniform(0.1, 0.9)); rain = float(rng.choice([0, 0, 0, 2.5, 12]))
    et0, ea = P.et0_pm(tmax, tmin, rh, u2, rs, doy)
    kc = P.kc_for_day(crop, das, u2, P.rhmin_from(tmax, ea))
    req = P.irrigation_requirement(crop, et0, kc, theta, ndvi, rain)
    climate.append({"in": [tmax, tmin, rh, u2, rs, doy, crop, das, theta, ndvi, rain], "et0": et0, "kc": kc, "gross": req["gross"], "dr": req["dr"]})
X2 = e2[ENGINE2_FEATURES].values
p2 = predict_exported(m2, X2)[:, 0]
floc = [{"floc": f, "dose": float(d), "rem": P.turbidity_removal(f, float(d)), "rec": P.water_recovery(f, float(d))} for f in ("F1", "F2", "MF5250") for d in (0, 30, 60, 150, 200, 550, 850, 900, 1100)]
out = {"water": water, "climate": climate, "engine2": {"X": X2.tolist(), "y": p2.tolist()}, "floc": floc}
json.dump(out, open(os.path.join(ROOT, "frontend", "scripts", "parity_fixtures.json"), "w"))
print("fixtures", len(water), len(climate), len(p2), len(floc))
