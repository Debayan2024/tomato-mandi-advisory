# Tomato Saathi: Mandi Advisory and Price Forecasting

Tomato Saathi helps Indian tomato farmers answer three questions:

- **When should I plant?**
- **Which mandi should I sell at?**
- **What price and gross earning can I expect?**

**Website:** https://debayan2024.github.io/tomato-mandi-advisory/

## What it does

The farmer chooses a state and district, then enters land area (acres) and seed quantity (grams). Tomato Saathi then:

- estimates the harvest from the land and seed
- checks every planting date starting tomorrow: the next 30 days in the app, and on the website up to the last date the farmer picks (at most one year)
- compares every mandi in the district for Hybrid, Deshi and Other tomatoes
- prefers mandis that trade enough each day to absorb one trip's load
- shows the best planting date, harvest date, mandi, expected price and gross earning for each variety
- shows government mandi prices when they are available
- gives a mandi comparison and a price chart

The website asks for the visitor's location and opens on their district and language. The location is worked out in the browser and is not sent anywhere.

The website has a mobile-app layout with Home, Market and Chart screens, in English, Hindi and Marathi.

## Two versions

| Version | Where it runs | Government prices |
|---|---|---|
| Streamlit app (`app.py`) | Streamlit Community Cloud | Fetched when the page is used, cached for 1 hour |
| Static website (`website/`) | GitHub Pages; the model runs in the browser | Fetched by GitHub Actions four times a day |

## How accurate is it?

Treat the prices as rough estimates, not promises. On unseen data (November 2025 to May 2026):

| Measure | Value |
|---|---|
| Mean absolute error | ₹907 per quintal (about ₹9 per kg) |
| RMSE | ₹1,301 per quintal |
| R² | 0.16 |
| Weighted absolute percentage error | 36% |

The model knows the mandi, state, typical arrival volume, time of year and variety. It does not know recent prices, weather or long-term trends.

## Data

APMC arrivals and prices from the [India Data Portal](https://ckandev.indiadataportal.com/dataset/agriculture-marketing), 1 January 2021 to 31 May 2026.

- 26.5 million records across all commodities
- 1.05 million clean tomato records
- 27 states, 501 districts, 1,835 mandi names

## Model

LightGBM regressor that predicts the modal price (₹ per quintal).

| Input | Meaning |
|---|---|
| Mandi and state average price | Learned from the training period only |
| Arrival volume | The mandi's typical daily arrivals, and its interaction with the mandi average |
| Week and month | Encoded as sine and cosine to capture seasons |
| Variety | Hybrid, Deshi or Other |

## Assumptions used for planning

| Item | Value |
|---|---|
| Days to harvest | Deshi 70, Other 75, Hybrid 80 |
| Yield | 22 tonnes per acre |
| Seed needed | 50 g per acre |
| Harvest trips | 5.5 |

Earnings are gross sales value, before seed, labour, transport and commission costs.

## Run the Streamlit app

    pip install -r requirements.txt
    streamlit run app.py

Government prices are optional. To enable them, add your data.gov.in key to `.streamlit/secrets.toml`, and do not commit that file:

    DATA_GOV_API_KEY = "your-key"

## Run or update the website

See [website/README.md](website/README.md).

## Repository layout

    app.py                    Streamlit app
    requirements.txt          Python packages
    tomato_artifacts.joblib   Trained model and lookup tables
    website/                  Static website and its tools
    .github/workflows/        Website deployment
    project.md                Work history, decisions, bugs and open issues

## Built with

Python, pandas, NumPy, LightGBM, scikit-learn, Streamlit, JavaScript, HTML, CSS, GitHub Actions and GitHub Pages.
