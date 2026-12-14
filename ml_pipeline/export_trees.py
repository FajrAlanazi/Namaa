"""
Namaa — export trained models to a compact, framework-free JSON format ("namaa-model-v1") that the browser
evaluates offline (frontend/src/engine/inference.ts). A Python reference evaluator (predict_exported) is used
to prove export parity before shipping.

Supported: LightGBM, XGBoost, scikit-learn RandomForest/ExtraTrees, CatBoost (oblivious trees), sklearn MLP.
"""
import json, os, tempfile
import numpy as np


def _r(x):
    return float(np.float64(x))


def _lgb(m, features, task, n_classes):
    d = m.booster_.dump_model()
    k = d["num_tree_per_iteration"]
    trees = []
    for i, ti in enumerate(d["tree_info"]):
        f, t, l, r, ml, v = [], [], [], [], [], []
        def walk(node):
            idx = len(f)
            f.append(-1); t.append(0.0); l.append(-1); r.append(-1); ml.append(0); v.append(0.0)
            if "leaf_value" in node and "split_feature" not in node:
                v[idx] = _r(node["leaf_value"])
                return idx
            assert node["decision_type"] == "<="
            f[idx] = int(node["split_feature"]); t[idx] = _r(node["threshold"])
            ml[idx] = 1 if node.get("default_left", True) else 0
            li = walk(node["left_child"]); ri = walk(node["right_child"])
            l[idx] = li; r[idx] = ri
            return idx
        walk(ti["tree_structure"])
        trees.append({"c": i % k, "f": f, "t": t, "l": l, "r": r, "m": ml, "v": v})
    return {"kind": "trees", "agg": "sum", "op": "le", "f32": False, "base": [0.0] * k, "trees": trees,
            "post": "softmax" if task == "multiclass" else "identity"}


def _xgb(m, features, task, n_classes):
    booster = m.get_booster()
    cfg = json.loads(booster.save_config())
    base = float(cfg["learner"]["learner_model_param"]["base_score"].strip("[]").split(",")[0])
    dumps = booster.get_dump(dump_format="json")
    k = n_classes if task == "multiclass" else 1
    name_to_idx = {n: i for i, n in enumerate(features)}
    trees = []
    for i, s in enumerate(dumps):
        root = json.loads(s)
        f, t, l, r, ml, v = [], [], [], [], [], []
        def walk(node):
            idx = len(f)
            f.append(-1); t.append(0.0); l.append(-1); r.append(-1); ml.append(0); v.append(0.0)
            if "leaf" in node:
                v[idx] = _r(node["leaf"]); return idx
            feat = node["split"]
            fi = name_to_idx[feat] if feat in name_to_idx else int(feat.lstrip("f"))
            f[idx] = fi; t[idx] = _r(node["split_condition"])
            kids = {c["nodeid"]: c for c in node["children"]}
            ml[idx] = 1 if node["missing"] == node["yes"] else 0
            li = walk(kids[node["yes"]]); ri = walk(kids[node["no"]])
            l[idx] = li; r[idx] = ri
            return idx
        walk(root)
        trees.append({"c": i % k, "f": f, "t": t, "l": l, "r": r, "m": ml, "v": v})
    basev = [0.0] * k if task == "multiclass" else [base]
    return {"kind": "trees", "agg": "sum", "op": "lt", "f32": True, "base": basev, "trees": trees,
            "post": "softmax" if task == "multiclass" else "identity"}


def _forest(m, features, task, n_classes):
    trees = []
    for est in m.estimators_:
        tr = est.tree_
        vals = tr.value
        f = [int(x) if x >= 0 else -1 for x in tr.feature]
        v = []
        for n in range(tr.node_count):
            if tr.children_left[n] == -1:
                if task == "multiclass":
                    p = vals[n][0] / max(vals[n][0].sum(), 1e-12)
                    v.append([round(float(x), 6) for x in p])
                else:
                    v.append(_r(vals[n][0][0]))
            else:
                v.append(0)
        trees.append({"c": 0, "f": f, "t": [_r(x) for x in tr.threshold], "l": [int(x) for x in tr.children_left],
                      "r": [int(x) for x in tr.children_right], "m": [1] * tr.node_count, "v": v})
    return {"kind": "trees", "agg": "mean", "op": "le", "f32": True, "base": [0.0] * (n_classes if task == "multiclass" else 1),
            "trees": trees, "post": "proba" if task == "multiclass" else "identity"}


def _catboost(m, features, task, n_classes):
    tmp = tempfile.mktemp(suffix=".json")
    m.save_model(tmp, format="json")
    with open(tmp) as fh:
        js = json.load(fh)
    os.remove(tmp)
    dim = n_classes if task == "multiclass" else 1
    trees = []
    for tr in js["oblivious_trees"]:
        sp = [(s["float_feature_index"], _r(s["border"])) for s in tr["splits"]]
        trees.append({"s": [[a, b] for a, b in sp], "v": [_r(x) for x in tr["leaf_values"]]})
    sb = js.get("scale_and_bias", [1.0, [0.0] * dim])
    bias = sb[1] if isinstance(sb[1], list) else [sb[1]]
    return {"kind": "oblivious", "dim": dim, "scale": float(sb[0]), "bias": [float(b) for b in bias] or [0.0] * dim,
            "trees": trees, "post": "softmax" if task == "multiclass" else "identity"}


def _mlp(m, features, task, n_classes):
    sc, net = m.steps[0][1], m.steps[-1][1]
    return {"kind": "mlp", "mean": sc.mean_.tolist(), "scale": sc.scale_.tolist(),
            "W": [w.tolist() for w in net.coefs_], "b": [b.tolist() for b in net.intercepts_],
            "act": net.activation, "post": "softmax" if task == "multiclass" else "identity"}


def export_model(algo, m, features, task, n_classes=1):
    if algo == "LightGBM":
        body = _lgb(m, features, task, n_classes)
    elif algo == "XGBoost":
        body = _xgb(m, features, task, n_classes)
    elif algo in ("RandomForest", "ExtraTrees"):
        body = _forest(m, features, task, n_classes)
    elif algo == "CatBoost":
        body = _catboost(m, features, task, n_classes)
    elif algo == "DeepMLP":
        body = _mlp(m, features, task, n_classes)
    else:
        raise ValueError(algo)
    out = {"format": "namaa-model-v1", "algo": algo, "task": task, "n_classes": n_classes, "features": features}
    out.update(body)
    return out


# ------------------------------------------------------------------ reference evaluator (mirrors inference.ts)
def _softmax(z):
    z = z - z.max()
    e = np.exp(z)
    return e / e.sum()


def _tree_leaf(tr, x, op, f32):
    n = 0
    while tr["f"][n] != -1:
        xv = x[tr["f"][n]]
        if np.isnan(xv):
            n = tr["l"][n] if tr["m"][n] else tr["r"][n]; continue
        if f32:
            xv = float(np.float32(xv))
        go_left = xv <= tr["t"][n] if op == "le" else xv < tr["t"][n]
        n = tr["l"][n] if go_left else tr["r"][n]
    return tr["v"][n]


def predict_one(model, x):
    k = model["n_classes"] if model["task"] == "multiclass" else 1
    if model["kind"] == "trees":
        acc = np.array(model["base"], dtype=float)
        for tr in model["trees"]:
            v = _tree_leaf(tr, x, model["op"], model["f32"])
            if isinstance(v, list):
                acc += np.array(v)
            else:
                acc[tr["c"]] += v
        if model["agg"] == "mean":
            acc /= len(model["trees"])
    elif model["kind"] == "oblivious":
        acc = np.zeros(model["dim"])
        for tr in model["trees"]:
            idx = 0
            for j, (fi, b) in enumerate(tr["s"]):
                if float(np.float32(x[fi])) > b:
                    idx |= (1 << j)
            acc += np.array(tr["v"][idx * model["dim"]:(idx + 1) * model["dim"]])
        acc = acc * model["scale"] + np.array(model["bias"])
    else:  # mlp
        h = (np.asarray(x, float) - np.array(model["mean"])) / np.array(model["scale"])
        for i, (W, b) in enumerate(zip(model["W"], model["b"])):
            h = h @ np.array(W) + np.array(b)
            if i < len(model["W"]) - 1:
                h = np.maximum(h, 0) if model["act"] == "relu" else np.tanh(h)
        acc = h
    if model["post"] == "softmax":
        return _softmax(acc)
    return acc[:k] if model["post"] == "identity" else acc


def predict_exported(model, X):
    return np.array([predict_one(model, x) for x in X])
