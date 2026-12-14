"""
Namaa — ingest REAL external data into data/raw/ (run once; results are committed).

Sources (all public, with provenance written to data/raw/PROVENANCE.json):
  1. Open-Meteo Historical Weather API (ERA5-based reanalysis) — Arar daily climate 2023-01-01..2024-12-31.
     The API host is not reachable from the build sandbox, so the JSON was retrieved in a desktop browser
     and transferred as plain numbers; per-year column sums were verified against the API response.
  2. WQChartPy example hydrochemistry datasets (jyangfsu/WQChartPy, GPL-3.0):
     Liu et al. 2021, Yang et al. 2020, Moreno Merino et al. 2021 — 3,686 real groundwater analyses.
  3. EcoIrrigate soil-moisture dataset (spyder0010/EcoIrrigate; Mendeley Data DOI 10.17632/8x4v7yy3ds.1)
     — 21,312 real 15-minute capacitive soil-moisture records (Kolkata, Jan–Apr 2025).

Usage:  python ml_pipeline/ingest_real_data.py --wqchartpy <path> --ecoirrigate <path>
"""
import argparse, hashlib, json, os, shutil
import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")

OPEN_METEO_URL = ("https://archive-api.open-meteo.com/v1/archive?latitude=30.9753&longitude=41.0381"
                  "&start_date=2023-01-01&end_date=2025-12-31&daily=temperature_2m_max,temperature_2m_min,"
                  "relative_humidity_2m_mean,wind_speed_10m_mean,shortwave_radiation_sum,precipitation_sum,"
                  "et0_fao_evapotranspiration&wind_speed_unit=ms&timezone=Asia%2FRiyadh")
OM_COLS = ["tmax_c", "tmin_c", "rh_mean_pct", "wind10_ms", "rs_mj_m2", "precip_mm", "et0_fao_openmeteo_mm"]
# column sums reported by the API response itself (verification)
OM_EXPECTED = {
    2023: [10745.8, 6050.3, 13052, 1416.42, 7418.58, 114.4, 2330.9],
    2024: [10726.2, 6170.8, 12496, 1373.84, 7529.85, 94.9, 2367.43],
}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def ingest_open_meteo():
    frames = []
    for year in (2023, 2024):
        arr = np.loadtxt(os.path.join(RAW, f"_om_{year}.txt"), delimiter=",")
        sums = arr.sum(axis=0)
        assert np.allclose(sums, OM_EXPECTED[year], atol=0.02), f"checksum mismatch {year}: {sums}"
        dates = pd.date_range(f"{year}-01-01", periods=arr.shape[0], freq="D")
        df = pd.DataFrame(arr, columns=OM_COLS)
        df.insert(0, "date", dates.strftime("%Y-%m-%d"))
        frames.append(df)
    out = pd.concat(frames, ignore_index=True)
    path = os.path.join(RAW, "open_meteo_arar_daily_2023_2024.csv")
    out.to_csv(path, index=False)
    for year in (2023, 2024):
        os.remove(os.path.join(RAW, f"_om_{year}.txt"))
    return path, len(out)


def ingest_wqchartpy(src):
    files = {
        "data_Liu_et_al_2021.csv": "wq_liu_2021.csv",
        "data_Yang_et_al_2020.csv": "wq_yang_2020.csv",
        "data_Moreno_Merino _et_al_2021.csv": "wq_moreno_merino_2021.csv",
    }
    out = {}
    for s, d in files.items():
        dst = os.path.join(RAW, d)
        shutil.copyfile(os.path.join(src, "data", s), dst)
        out[d] = len(pd.read_csv(dst))
    return out


def ingest_ecoirrigate(src):
    dst = os.path.join(RAW, "ecoirrigate_kolkata_unified_dataset.csv")
    shutil.copyfile(os.path.join(src, "New_Dataset", "kolkata_unified_dataset.csv"), dst)
    return dst, len(pd.read_csv(dst))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--wqchartpy", required=True)
    ap.add_argument("--ecoirrigate", required=True)
    ap.add_argument("--wqchartpy-commit", default="")
    ap.add_argument("--ecoirrigate-commit", default="")
    a = ap.parse_args()
    os.makedirs(RAW, exist_ok=True)
    om_path, om_n = ingest_open_meteo()
    wq = ingest_wqchartpy(a.wqchartpy)
    eco_path, eco_n = ingest_ecoirrigate(a.ecoirrigate)
    prov = {
        "open_meteo_arar_daily_2023_2024.csv": {
            "rows": om_n, "source": "Open-Meteo Historical Weather API (ERA5 / ERA5-Land reanalysis)",
            "request_url": OPEN_METEO_URL, "imported_range": "2023-01-01..2024-12-31",
            "grid_cell": {"lat": 30.966606, "lon": 41.0545, "elevation_m": 548},
            "license": "CC BY 4.0 (Open-Meteo data terms)", "verification": "per-year column sums match API response",
            "columns": OM_COLS},
        "wq_liu_2021.csv": {"rows": wq["wq_liu_2021.csv"], "source": "Liu et al. (2021) groundwater dataset as distributed with WQChartPy",
                             "repo": "https://github.com/jyangfsu/WQChartPy", "commit": a.wqchartpy_commit, "license": "GPL-3.0 (WQChartPy repository)"},
        "wq_yang_2020.csv": {"rows": wq["wq_yang_2020.csv"], "source": "Yang et al. (2020) groundwater dataset as distributed with WQChartPy",
                              "repo": "https://github.com/jyangfsu/WQChartPy", "commit": a.wqchartpy_commit, "license": "GPL-3.0 (WQChartPy repository)"},
        "wq_moreno_merino_2021.csv": {"rows": wq["wq_moreno_merino_2021.csv"], "source": "Moreno Merino et al. (2021) dataset as distributed with WQChartPy",
                                       "repo": "https://github.com/jyangfsu/WQChartPy", "commit": a.wqchartpy_commit, "license": "GPL-3.0 (WQChartPy repository)"},
        "ecoirrigate_kolkata_unified_dataset.csv": {"rows": eco_n, "source": "EcoIrrigate multi-sensor soil moisture dataset (Kolkata, Jan-Apr 2025)",
                                                     "repo": "https://github.com/spyder0010/EcoIrrigate", "commit": a.ecoirrigate_commit,
                                                     "doi": "10.17632/8x4v7yy3ds.1", "license": "see Mendeley Data record (DOI)"},
    }
    for k in prov:
        prov[k]["sha256"] = sha256(os.path.join(RAW, k))
    with open(os.path.join(RAW, "PROVENANCE.json"), "w", encoding="utf-8") as f:
        json.dump(prov, f, indent=2, ensure_ascii=False)
    print(json.dumps({k: v["rows"] for k, v in prov.items()}, indent=1))


if __name__ == "__main__":
    main()
