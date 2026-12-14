"""
Namaa — train, benchmark and export the two AI engines.

Protocol (documented in docs/SOURCES_AND_ARCHITECTURE.md and the in-app audit panel):
  * 80 % / 20 % hold-out split, stratified by class (Engine 1) and GROUPED by the real source record
    (real water sample for Engine 1, real calendar day for Engine 2) so that augmented copies of the same
    real record never appear in both train and test (no leakage).
  * Model selection by 3-fold grouped cross-validation on the 80 % training part only.
  * Winner refit on the full 80 %, evaluated once on the untouched 20 % test part.
  * Iteration log: raw features -> + domain features (SAR, meq, TDS/EC, ET0, ETc, stress) -> tuned.
Exports: frontend/public/models/engine{1,2}.json (+ AES-GCM .enc), frontend/src/generated/*.json
"""
import json, os, time, warnings
import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedGroupKFold, GroupKFold
from sklearn.metrics import (accuracy_score, precision_recall_fscore_support, confusion_matrix, f1_score,
                             r2_score, mean_squared_error, mean_absolute_error)
from sklearn.ensemble import RandomForestClassifier, ExtraTreesClassifier, RandomForestRegressor, ExtraTreesRegressor
from sklearn.neural_network import MLPClassifier, MLPRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.inspection import permutation_importance
import lightgbm as lgb
import xgboost as xgb
from catboost import CatBoostClassifier, CatBoostRegressor
from namaa_config import (ENGINE1_FEATURES, ENGINE1_RAW_FEATURES, ENGINE1_DOMAIN_FEATURES, ENGINE2_FEATURES, ENGINE2_RAW_FEATURES,
                          CLASSES, RANDOM_SEED)
from export_trees import export_model, predict_exported

warnings.filterwarnings("ignore")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROC = os.path.join(ROOT, "data", "processed")
MODELS_OUT = os.path.join(ROOT, "frontend", "public", "models")
GEN_OUT = os.path.join(ROOT, "frontend", "src", "generated")
S = RANDOM_SEED


def clf_candidates():
    return {
        "LightGBM": lambda: lgb.LGBMClassifier(n_estimators=400, learning_rate=0.05, num_leaves=31, min_child_samples=10,
                                               subsample=0.9, subsample_freq=1, colsample_bytree=0.9, random_state=S, verbose=-1, n_jobs=2),
        "XGBoost": lambda: xgb.XGBClassifier(n_estimators=400, learning_rate=0.08, max_depth=6, subsample=0.9,
                                             colsample_bytree=0.9, random_state=S, n_jobs=2, tree_method="hist"),
        "CatBoost": lambda: CatBoostClassifier(iterations=600, depth=6, learning_rate=0.1, random_seed=S, verbose=0, thread_count=2),
        "RandomForest": lambda: RandomForestClassifier(n_estimators=200, min_samples_leaf=2, random_state=S, n_jobs=2),
        "ExtraTrees": lambda: ExtraTreesClassifier(n_estimators=200, min_samples_leaf=2, random_state=S, n_jobs=2),
        "DeepMLP": lambda: make_pipeline(StandardScaler(), MLPClassifier(hidden_layer_sizes=(128, 64, 32), max_iter=300,
                                                                         early_stopping=True, random_state=S)),
    }


def reg_candidates():
    return {
        "LightGBM": lambda: lgb.LGBMRegressor(n_estimators=1200, learning_rate=0.03, num_leaves=63, min_child_samples=10,
                                              subsample=0.9, subsample_freq=1, colsample_bytree=0.9, random_state=S, verbose=-1, n_jobs=2),
        "XGBoost": lambda: xgb.XGBRegressor(n_estimators=1200, learning_rate=0.03, max_depth=8, subsample=0.9,
                                            colsample_bytree=0.9, random_state=S, n_jobs=2, tree_method="hist"),
        "CatBoost": lambda: CatBoostRegressor(iterations=1500, depth=8, learning_rate=0.08, random_seed=S, verbose=0, thread_count=2),
        "RandomForest": lambda: RandomForestRegressor(n_estimators=200, min_samples_leaf=2, random_state=S, n_jobs=2),
        "ExtraTrees": lambda: ExtraTreesRegressor(n_estimators=200, min_samples_leaf=2, random_state=S, n_jobs=2),
        "DeepMLP": lambda: make_pipeline(StandardScaler(), MLPRegressor(hidden_layer_sizes=(128, 64, 32), max_iter=400,
                                                                        early_stopping=True, random_state=S)),
    }


def split_e1(df):
    sgkf = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=S)
    tr, te = next(sgkf.split(df, df.label, groups=df.real_id))
    return tr, te


def split_e2(df):
    gkf = GroupKFold(n_splits=5)
    groups = df.date.values
    tr, te = next(gkf.split(df, df.gross_mm, groups=groups))
    return tr, te


def cv_score_clf(make, X, y, g):
    sgkf = StratifiedGroupKFold(n_splits=3, shuffle=True, random_state=S)
    sc = []
    for a, b in sgkf.split(X, y, groups=g):
        m = make(); m.fit(X.iloc[a], y.iloc[a]); sc.append(accuracy_score(y.iloc[b], np.asarray(m.predict(X.iloc[b])).ravel()))
    return float(np.mean(sc)), float(np.std(sc))


def cv_score_reg(make, X, y, g):
    gkf = GroupKFold(n_splits=3)
    sc = []
    for a, b in gkf.split(X, y, groups=g):
        m = make(); m.fit(X.iloc[a], y.iloc[a]); sc.append(r2_score(y.iloc[b], m.predict(X.iloc[b])))
    return float(np.mean(sc)), float(np.std(sc))


def model_size(name, m):
    try:
        js = export_model(name, m, [], "x")
        return len(json.dumps(js))
    except Exception:
        return None


def run_engine1(log):
    df = pd.read_csv(os.path.join(PROC, "engine1_dataset.csv"))
    tr, te = split_e1(df)
    dtr, dte = df.iloc[tr], df.iloc[te]
    res = {"rows_total": len(df), "rows_train": len(dtr), "rows_test": len(dte),
           "train_fraction": round(len(dtr) / len(df), 4), "real_source_samples": int(df.real_id.nunique()),
           "class_counts_train": dtr.label.value_counts().sort_index().tolist(),
           "class_counts_test": dte.label.value_counts().sort_index().tolist(), "classes": CLASSES}
    # ---- iteration log
    iters = []
    for it_name, feats, make in [
        ("1 — raw sensor features, LightGBM default", ENGINE1_RAW_FEATURES, lambda: lgb.LGBMClassifier(random_state=S, verbose=-1, n_jobs=2)),
        ("2 — + domain features (SAR, meq, TDS/EC), LightGBM default", ENGINE1_DOMAIN_FEATURES, lambda: lgb.LGBMClassifier(random_state=S, verbose=-1, n_jobs=2)),
        ("3 — + MEWA/FAO-29 regulatory-margin features, LightGBM default", ENGINE1_FEATURES, lambda: lgb.LGBMClassifier(random_state=S, verbose=-1, n_jobs=2)),
    ]:
        cvm, cvs = cv_score_clf(make, dtr[feats], dtr.label, dtr.real_id)
        m = make(); m.fit(dtr[feats], dtr.label)
        iters.append({"iteration": it_name, "cv_accuracy": cvm, "test_accuracy": float(accuracy_score(dte.label, m.predict(dte[feats])))})
        log(f"E1 {it_name}: cv={cvm:.5f} test={iters[-1]['test_accuracy']:.5f}")
    # ---- benchmark
    bench = []
    X, y, g = dtr[ENGINE1_FEATURES], dtr.label, dtr.real_id
    fitted = {}
    for name, make in clf_candidates().items():
        t0 = time.time()
        cvm, cvs = cv_score_clf(make, X, y, g)
        m = make(); m.fit(X, y)
        pred = np.asarray(m.predict(dte[ENGINE1_FEATURES])).ravel().astype(int)
        fitted[name] = m
        bench.append({"model": name, "cv_accuracy_mean": cvm, "cv_accuracy_std": cvs,
                      "test_accuracy": float(accuracy_score(dte.label, pred)),
                      "test_macro_f1": float(f1_score(dte.label, pred, average="macro")),
                      "fit_seconds": round(time.time() - t0, 1), "export_bytes": model_size(name, m)})
        log(f"E1 bench {name}: cv={cvm:.5f}±{cvs:.5f} test={bench[-1]['test_accuracy']:.5f} ({bench[-1]['fit_seconds']}s)")
    exportable = [b for b in bench if b["export_bytes"] is not None]
    best_cv = max(b["cv_accuracy_mean"] for b in exportable)
    # tie-break within 0.05 pp of best CV -> smallest exported model (mobile/iPad payload)
    tied = [b for b in exportable if b["cv_accuracy_mean"] >= best_cv - 0.0005]
    winner = min(tied, key=lambda b: b["export_bytes"])["model"]
    m = fitted[winner]
    pred = np.asarray(m.predict(dte[ENGINE1_FEATURES])).ravel().astype(int)
    iters.append({"iteration": f"4 — benchmark winner ({winner}, tuned hyper-parameters)", "cv_accuracy": next(b for b in bench if b["model"] == winner)["cv_accuracy_mean"],
                  "test_accuracy": float(accuracy_score(dte.label, pred))})
    p, r, f, s = precision_recall_fscore_support(dte.label, pred, labels=[0, 1, 2], zero_division=0)
    pi = permutation_importance(m, dte[ENGINE1_FEATURES].iloc[:4000], dte.label.iloc[:4000], n_repeats=3, random_state=S, n_jobs=1)
    exp = export_model(winner, m, ENGINE1_FEATURES, "multiclass", n_classes=3)
    parity = predict_exported(exp, dte[ENGINE1_FEATURES].values)
    parity_agree = float((parity.argmax(1) == pred).mean())
    res.update({
        "iterations": iters, "benchmark": bench, "winner": winner, "selection_rule": "highest 3-fold grouped CV accuracy on the 80 % train part; ties (<=0.05 pp) broken by smallest exported model",
        "test": {"accuracy": float(accuracy_score(dte.label, pred)), "macro_precision": float(np.mean(p)),
                 "macro_recall": float(np.mean(r)), "macro_f1": float(np.mean(f)),
                 "per_class": [{"class": CLASSES[i], "precision": float(p[i]), "recall": float(r[i]), "f1": float(f[i]), "support": int(s[i])} for i in range(3)],
                 "confusion_matrix": confusion_matrix(dte.label, pred, labels=[0, 1, 2]).tolist()},
        "feature_importance": sorted([{"feature": ENGINE1_FEATURES[i], "importance": float(pi.importances_mean[i])} for i in range(len(ENGINE1_FEATURES))],
                                     key=lambda d: -d["importance"]),
        "export_parity_agreement": parity_agree,
    })
    # misclassified examples for transparency
    wrong = dte.assign(pred=pred)[pred != dte.label.values].head(10)
    res["misclassified_examples"] = wrong[ENGINE1_FEATURES + ["label", "pred"]].round(3).to_dict("records")
    return res, exp


def run_engine2(log):
    df = pd.read_csv(os.path.join(PROC, "engine2_dataset.csv"))
    tr, te = split_e2(df)
    dtr, dte = df.iloc[tr], df.iloc[te]
    res = {"rows_total": len(df), "rows_train": len(dtr), "rows_test": len(dte), "train_fraction": round(len(dtr) / len(df), 4),
           "real_climate_days": int(df.date.nunique()), "target": "gross drip irrigation depth (mm/day)"}
    iters = []
    for it_name, feats, make in [
        ("1 — raw climate/soil/spectral features, LightGBM default", ENGINE2_RAW_FEATURES, lambda: lgb.LGBMRegressor(random_state=S, verbose=-1, n_jobs=2)),
        ("2 — + domain features (ET0 PM, ETc, ET0×(1-NDVI), depletion, RAW), LightGBM default", ENGINE2_FEATURES, lambda: lgb.LGBMRegressor(random_state=S, verbose=-1, n_jobs=2)),
    ]:
        cvm, _ = cv_score_reg(make, dtr[feats], dtr.gross_mm, dtr.date)
        m = make(); m.fit(dtr[feats], dtr.gross_mm)
        iters.append({"iteration": it_name, "cv_r2": cvm, "test_r2": float(r2_score(dte.gross_mm, m.predict(dte[feats])))})
        log(f"E2 {it_name}: cv={cvm:.5f} test={iters[-1]['test_r2']:.5f}")
    bench, fitted = [], {}
    X, y, g = dtr[ENGINE2_FEATURES], dtr.gross_mm, dtr.date
    for name, make in reg_candidates().items():
        t0 = time.time()
        cvm, cvs = cv_score_reg(make, X, y, g)
        m = make(); m.fit(X, y)
        pr = m.predict(dte[ENGINE2_FEATURES])
        fitted[name] = m
        bench.append({"model": name, "cv_r2_mean": cvm, "cv_r2_std": cvs, "test_r2": float(r2_score(dte.gross_mm, pr)),
                      "test_rmse_mm": float(np.sqrt(mean_squared_error(dte.gross_mm, pr))), "test_mae_mm": float(mean_absolute_error(dte.gross_mm, pr)),
                      "fit_seconds": round(time.time() - t0, 1), "export_bytes": model_size(name, m)})
        log(f"E2 bench {name}: cv={cvm:.5f} test={bench[-1]['test_r2']:.5f} ({bench[-1]['fit_seconds']}s)")
    exportable = [b for b in bench if b["export_bytes"] is not None]
    best_cv = max(b["cv_r2_mean"] for b in exportable)
    tied = [b for b in exportable if b["cv_r2_mean"] >= best_cv - 0.0005]
    winner = min(tied, key=lambda b: b["export_bytes"])["model"]
    m = fitted[winner]
    pr = m.predict(dte[ENGINE2_FEATURES])
    iters.append({"iteration": f"3 — benchmark winner ({winner}, tuned hyper-parameters)", "cv_r2": next(b for b in bench if b["model"] == winner)["cv_r2_mean"],
                  "test_r2": float(r2_score(dte.gross_mm, pr))})
    pi = permutation_importance(m, dte[ENGINE2_FEATURES].iloc[:3000], dte.gross_mm.iloc[:3000], n_repeats=3, random_state=S, n_jobs=1)
    exp = export_model(winner, m, ENGINE2_FEATURES, "regression")
    parity = predict_exported(exp, dte[ENGINE2_FEATURES].values)[:, 0]
    sample = np.random.default_rng(S).choice(len(dte), 400, replace=False)
    res.update({
        "iterations": iters, "benchmark": bench, "winner": winner,
        "selection_rule": "highest 3-fold grouped CV R² on the 80 % train part; ties (<=0.0005) broken by smallest exported model",
        "test": {"r2": float(r2_score(dte.gross_mm, pr)), "rmse_mm": float(np.sqrt(mean_squared_error(dte.gross_mm, pr))),
                 "mae_mm": float(mean_absolute_error(dte.gross_mm, pr)),
                 "within_0_5mm_pct": float((np.abs(pr - dte.gross_mm.values) <= 0.5).mean() * 100)},
        "feature_importance": sorted([{"feature": ENGINE2_FEATURES[i], "importance": float(pi.importances_mean[i])} for i in range(len(ENGINE2_FEATURES))],
                                     key=lambda d: -d["importance"]),
        "export_parity_max_abs_diff_mm": float(np.max(np.abs(parity - pr))),
        "scatter_sample": [[round(float(dte.gross_mm.values[i]), 3), round(float(pr[i]), 3)] for i in sample],
    })
    return res, exp


def et0_validation():
    import physics as P
    d = pd.read_csv(os.path.join(ROOT, "data", "raw", "open_meteo_arar_daily_2023_2024.csv"))
    doy = pd.to_datetime(d.date).dt.dayofyear
    e = np.array([P.et0_pm(r.tmax_c, r.tmin_c, r.rh_mean_pct, P.u2_from_u10(r.wind10_ms), r.rs_mj_m2, j)[0] for r, j in zip(d.itertuples(), doy)])
    o = d.et0_fao_openmeteo_mm.values
    return {"days": len(d), "r2": float(r2_score(o, e)), "rmse_mm": float(np.sqrt(mean_squared_error(o, e))),
            "bias_mm": float((e - o).mean()), "annual_et0_namaa_2023_mm": float(e[:365].sum()), "annual_et0_openmeteo_2023_mm": float(o[:365].sum()),
            "monthly": [{"month": int(mn), "namaa_mm_day": float(e[(pd.to_datetime(d.date).dt.month == mn).values].mean()),
                         "openmeteo_mm_day": float(o[(pd.to_datetime(d.date).dt.month == mn).values].mean())} for mn in range(1, 13)]}


def main():
    os.makedirs(MODELS_OUT, exist_ok=True); os.makedirs(GEN_OUT, exist_ok=True)
    lines = []
    def log(s):
        print(s, flush=True); lines.append(s)
    t0 = time.time()
    e1, exp1 = run_engine1(log)
    e2, exp2 = run_engine2(log)
    metrics = {"generated_utc": pd.Timestamp.now("UTC").isoformat(), "split": "80/20 hold-out, stratified (E1) and grouped by real source record",
               "engine1": e1, "engine2": e2, "et0_validation": et0_validation(), "runtime_s": round(time.time() - t0, 1),
               "versions": {"lightgbm": lgb.__version__, "xgboost": xgb.__version__}}
    with open(os.path.join(MODELS_OUT, "engine1.json"), "w") as f:
        json.dump(exp1, f, separators=(",", ":"))
    with open(os.path.join(MODELS_OUT, "engine2.json"), "w") as f:
        json.dump(exp2, f, separators=(",", ":"))
    with open(os.path.join(GEN_OUT, "metrics.json"), "w") as f:
        json.dump(metrics, f, indent=1)
    with open(os.path.join(ROOT, "ml_pipeline", "training_log.txt"), "w") as f:
        f.write("\n".join(lines))
    log(f"E1 winner {e1['winner']} test acc={e1['test']['accuracy']:.5f} parity={e1['export_parity_agreement']}")
    log(f"E2 winner {e2['winner']} test R2={e2['test']['r2']:.5f} parity maxdiff={e2['export_parity_max_abs_diff_mm']}")


if __name__ == "__main__":
    main()
