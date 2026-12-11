# Tomato Saathi website

A static version of the Tomato Saathi Streamlit app (`app.py`). The price model runs in the
visitor's browser, so no server is needed.

Live at https://debayan2024.github.io/tomato-mandi-advisory/

Run the commands below from the repository root.

## Preview on your computer

    python -m http.server 8000 --directory website/site

Then open http://localhost:8000. (Opening `index.html` directly will not work.)

## Publish on GitHub Pages

1. Push this folder and `.github/workflows/deploy.yml` to the `main` branch.
2. Repository **Settings → Pages → Source**: choose **GitHub Actions**.
3. **Settings → Secrets and variables → Actions**: add `DATA_GOV_API_KEY`.
4. **Actions** tab: run **Deploy website**.

GitHub pauses scheduled workflows after 60 days without repository activity.
If government prices stop updating, re-enable the workflow in the Actions tab.

## After retraining the model

    python website/tools/export_model.py tomato_artifacts.joblib

Then rebuild the mandi positions used for location detection (needs `APMC_Merged.zip`):

    python website/tools/export_places.py data/merged/APMC_Merged.zip

Commit the new `website/site/data/model.json` and `places.json`, and push.

## Appear in Google search

1. Add the site at https://search.google.com/search-console (URL prefix).
2. Choose the "HTML tag" verification, paste the tag into `<head>` of
   `website/site/index.html`, push, then click Verify.
3. Submit `sitemap.xml` and request indexing for the home page.
4. Link to the site from your GitHub profile and other pages you own.
