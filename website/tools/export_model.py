"""Convert tomato_artifacts.joblib into site/data/model.json for the browser.

Run again after retraining:
    python tools/export_model.py path/to/tomato_artifacts.joblib
"""
import json
import sys
from pathlib import Path

import joblib

OUT = Path(__file__).resolve().parents[1] / "site" / "data" / "model.json"


def flatten(root):
    """One tree as parallel arrays. A negative child c points to leaf ~c."""
    tree = {"f": [], "t": [], "l": [], "r": [], "v": []}

    def walk(node):
        if "split_feature" not in node:
            tree["v"].append(node["leaf_value"])
            return ~(len(tree["v"]) - 1)
        # The browser code only handles plain numeric "<=" splits.
        if node["decision_type"] != "<=" or node["missing_type"] != "None":
            raise SystemExit("Unsupported split type; update site/engine.js first")
        i = len(tree["f"])
        tree["f"].append(node["split_feature"])
        tree["t"].append(node["threshold"])
        tree["l"].append(None)
        tree["r"].append(None)
        tree["l"][i] = walk(node["left_child"])
        tree["r"][i] = walk(node["right_child"])
        return i

    walk(root)
    return tree


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    art = joblib.load(sys.argv[1])
    dump = art["model"].booster_.dump_model()
    if dump["objective"] != "regression" or dump["average_output"]:
        raise SystemExit("Unsupported model type; update site/engine.js first")

    geo = {}
    for state, district, mandi in art["geo"].itertuples(index=False):
        geo.setdefault(state, {}).setdefault(district, []).append(mandi)

    data = {
        "features": list(art["features"]),
        "trees": [flatten(t["tree_structure"]) for t in dump["tree_info"]],
        "mandi_means": {k: float(v) for k, v in art["mandi_means"].items()},
        "state_means": {k: float(v) for k, v in art["state_means"].items()},
        "mandi_vol": {k: float(v) for k, v in art["mandi_vol"].items()},
        "train_mean": float(art["train_mean"]),
        "geo": geo,
    }
    if data["features"] != dump["feature_names"]:
        raise SystemExit("Feature order differs between artifacts and model")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
