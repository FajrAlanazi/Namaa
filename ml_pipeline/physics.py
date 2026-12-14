"""
Namaa — deterministic physics & regulatory logic (mirrored 1:1 in frontend/src/engine/physics.ts).
FAO-56 Penman-Monteith ET0, FAO-29 water-quality gate, flocculant dose-response, FAO-56 soil water balance.
"""
import math
import numpy as np
from namaa_config import (IRRIGATION_LIMITS, PROCESS_REUSE_LIMITS, FAO29_INFILTRATION, FLOCCULANTS,
                          SITE, CROPS, SOIL, DRIP)

EQ = {"na": 22.99, "ca": 20.04, "mg": 12.15, "k": 39.10}  # mg per meq


# ----------------------------------------------------------------- water chemistry
def sar(na_mgL, ca_mgL, mg_mgL):
    na = na_mgL / EQ["na"]; ca = ca_mgL / EQ["ca"]; mg = mg_mgL / EQ["mg"]
    return na / np.sqrt(np.maximum((ca + mg) / 2.0, 1e-6))


def ec_from_cations(na, ca, mg, k):
    """FAO-29/FAO-48: sum of cations (meq/L) ≈ EC (dS/m) × 10, valid 0.1–5 dS/m."""
    return (na / EQ["na"] + ca / EQ["ca"] + mg / EQ["mg"] + k / EQ["k"]) / 10.0


def tds_from_ec(ec):
    """FAO-48: TDS (mg/L) ≈ 640 × EC (dS/m) for EC 0.1–5 dS/m."""
    return 640.0 * ec


def infiltration_severe(ec, s):
    for lo, hi, _none, severe in FAO29_INFILTRATION:
        if lo <= s < hi:
            return ec < severe
    return ec < FAO29_INFILTRATION[-1][3]


def infil_severe_threshold(s):
    s = np.asarray(s, float)
    out = np.full(s.shape, FAO29_INFILTRATION[-1][3])
    for lo, hi, _none, severe in reversed(FAO29_INFILTRATION):
        out = np.where((s >= lo) & (s < hi), severe, out)
    return out


def margins(turb, ph, tds, ec, s):
    """Signed, normalised distance to every gate limit (>0 = inside the limit). Mirrored in physics.ts."""
    L, Pp = IRRIGATION_LIMITS, PROCESS_REUSE_LIMITS
    return {
        "m_turb_irr": (L["turbidity_max"]["value"] - turb) / L["turbidity_max"]["value"],
        "m_turb_proc": (Pp["turbidity_max"]["value"] - turb) / Pp["turbidity_max"]["value"],
        "m_ph_low": ph - L["ph_min"]["value"],
        "m_ph_high": L["ph_max"]["value"] - ph,
        "m_ph_proc": np.minimum(ph - Pp["ph_min"]["value"], Pp["ph_max"]["value"] - ph),
        "m_tds_irr": (L["tds_max"]["value"] - tds) / L["tds_max"]["value"],
        "m_tds_proc": (Pp["tds_max"]["value"] - tds) / Pp["tds_max"]["value"],
        "m_ec": (L["ec_max"]["value"] - ec) / L["ec_max"]["value"],
        "m_sar": (L["sar_max"]["value"] - s) / L["sar_max"]["value"],
        "m_infil": ec - infil_severe_threshold(s),
    }


def gate_label(na, ca, mg, ec, tds, ph, turb):
    """0 IRRIGATION, 1 MINING_REUSE, 2 RECIRCULATE — strictest MEWA ∩ FAO-29 (see namaa_config)."""
    s = float(sar(na, ca, mg))
    L = IRRIGATION_LIMITS
    irrig = (L["ph_min"]["value"] <= ph <= L["ph_max"]["value"] and turb <= L["turbidity_max"]["value"]
             and tds <= L["tds_max"]["value"] and ec <= L["ec_max"]["value"] and s <= L["sar_max"]["value"]
             and not infiltration_severe(ec, s))
    if irrig:
        return 0
    P = PROCESS_REUSE_LIMITS
    if P["ph_min"]["value"] <= ph <= P["ph_max"]["value"] and turb <= P["turbidity_max"]["value"] and tds <= P["tds_max"]["value"]:
        return 1
    return 2


# ----------------------------------------------------------------- flocculation (ASSUMPTION, lab-calibrated)
def turbidity_removal(floc, dose):
    f = FLOCCULANTS[floc]
    return f["turb_emax"] - (f["turb_emax"] - f["turb_e0"]) * math.exp(-max(dose, 0.0) / f["turb_k"])


def water_recovery(floc, dose):
    f = FLOCCULANTS[floc]
    if dose < f["rec_dlow"]:
        return max(0.40, f["rec_lo"] * (0.55 + 0.45 * dose / f["rec_dlow"]))
    r = f["rec_lo"] + (f["rec_hi"] - f["rec_lo"]) * (1 - math.exp(-(dose - f["rec_dlow"]) / f["rec_k"]))
    r -= f["rec_over"] * max(0.0, dose - f["rec_over_start"])
    return r


# Chemical increment that each flocculant adds on top of the source water (NAMAA_LAB / ASSUMPTION):
# Na delta from the lab (raw 36.78 -> MF5250 362.26, F1 35.00, F2 36.00); Ca/Mg deltas are assumptions.
def flocculant_delta(floc):
    raw_na = 36.78
    f = FLOCCULANTS[floc]
    base = FLOCCULANTS["F1"]
    return {"na": f["na_mgL"] - raw_na, "ca": f["ca_mgL"] - base["ca_mgL"],
            "mg": f["mg_mgL"] - base["mg_mgL"], "k": f["k_mgL"] - base["k_mgL"], "ph": f["ph"] - base["ph"]}


# ----------------------------------------------------------------- FAO-56 ET0 (daily)
def sat_vp(t):
    return 0.6108 * math.exp(17.27 * t / (t + 237.3))


def ra_mj(doy, lat_deg):
    phi = math.radians(lat_deg)
    dr = 1 + 0.033 * math.cos(2 * math.pi * doy / 365)
    dec = 0.409 * math.sin(2 * math.pi * doy / 365 - 1.39)
    ws = math.acos(max(-1.0, min(1.0, -math.tan(phi) * math.tan(dec))))
    return 24 * 60 / math.pi * 0.0820 * dr * (ws * math.sin(phi) * math.sin(dec) + math.cos(phi) * math.cos(dec) * math.sin(ws))


def u2_from_u10(u10):
    return u10 * 4.87 / math.log(67.8 * 10 - 5.42)


def et0_pm(tmax, tmin, rh_mean, u2, rs, doy, lat=SITE["lat_deg"], z=SITE["elev_m"]):
    t = (tmax + tmin) / 2
    p = 101.3 * ((293 - 0.0065 * z) / 293) ** 5.26
    gamma = 0.665e-3 * p
    es = (sat_vp(tmax) + sat_vp(tmin)) / 2
    ea = rh_mean / 100.0 * es
    delta = 4098 * sat_vp(t) / (t + 237.3) ** 2
    ra = ra_mj(doy, lat)
    rso = (0.75 + 2e-5 * z) * ra
    rs = min(rs, rso)
    rns = 0.77 * rs
    sigma = 4.903e-9
    rnl = sigma * (((tmax + 273.16) ** 4 + (tmin + 273.16) ** 4) / 2) * (0.34 - 0.14 * math.sqrt(max(ea, 0))) * \
        (1.35 * rs / rso - 0.35)
    rn = rns - rnl
    num = 0.408 * delta * rn + gamma * (900 / (t + 273)) * u2 * (es - ea)
    den = delta + gamma * (1 + 0.34 * u2)
    return max(0.0, num / den), ea


# ----------------------------------------------------------------- crop coefficient & water balance
def kc_for_day(crop_id, das, u2=2.0, rhmin=45.0):
    c = CROPS[crop_id]
    ini, dev, mid, late = c["stages"]
    kc_mid = c["kc_mid"] + (0.04 * (u2 - 2) - 0.004 * (rhmin - 45)) * (c["h_m"] / 3) ** 0.3  # FAO-56 Eq. 62
    kc_end = c["kc_end"] if c["kc_end"] < 0.45 else c["kc_end"] + (0.04 * (u2 - 2) - 0.004 * (rhmin - 45)) * (c["h_m"] / 3) ** 0.3
    total = ini + dev + mid + late
    d = das % total if crop_id == 2 else min(das, total)
    if d <= ini:
        return c["kc_ini"]
    if d <= ini + dev:
        return c["kc_ini"] + (kc_mid - c["kc_ini"]) * (d - ini) / max(dev, 1)
    if d <= ini + dev + mid:
        return kc_mid
    return kc_mid + (kc_end - kc_mid) * (d - ini - dev - mid) / max(late, 1)


def rhmin_from(tmax, ea):
    return max(5.0, min(100.0, 100 * ea / sat_vp(tmax)))


def ndvi_from_kc(kc, crop_id):
    """Expected healthy NDVI from Kc (ASSUMPTION: linear canopy relation, capped by crop ndvi_ref)."""
    ref = CROPS[crop_id]["ndvi_ref"]
    return max(0.12, min(ref, 0.12 + (ref - 0.12) * (kc - 0.2) / 0.95))


def irrigation_requirement(crop_id, et0, kc, theta_pct, ndvi, rain_mm):
    """Gross daily drip irrigation depth (mm) — FAO-56 Ch.8 water balance + NDVI stress tightening.
    Returns dict with intermediate terms for transparency."""
    c = CROPS[crop_id]
    fc, wp = SOIL["theta_fc"], SOIL["theta_wp"]
    theta = theta_pct / 100.0
    zr, p = c["zr_m"], c["p"]
    taw = 1000 * (fc - wp) * zr
    raw = p * taw
    dr = max(0.0, min(taw, 1000 * (fc - theta) * zr))
    etc = kc * et0
    ndvi_exp = ndvi_from_kc(kc, crop_id)  # healthy NDVI expected for this growth stage
    stress = max(0.0, min(1.0, (ndvi_exp - ndvi) / ndvi_exp))
    mad_target = 0.5 * raw * (1 - stress)
    peff = 0.75 * rain_mm
    net = max(0.0, etc - peff + DRIP["deficit_recovery_fraction"] * max(0.0, dr - mad_target))
    gross = min(DRIP["max_gross_mm_day"], net / DRIP["efficiency"])
    return {"etc": etc, "taw": taw, "raw": raw, "dr": dr, "stress": stress, "net": net, "gross": gross}
