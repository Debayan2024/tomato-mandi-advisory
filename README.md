# Tomato Saathi: Mandi Advisory and Price Forecasting

Tomato Saathi helps Indian tomato farmers answer three questions:

- **When should I plant?**
- **Which mandi should I sell at?**
- **What price and gross earning can I expect?**

**Website:** https://debayan2024.github.io/tomato-mandi-advisory/

## What it does

The farmer chooses a state and district and describes the farm. The website asks for land area, variety and farming setup (with optional spacing, staking, watering and season); the Streamlit app asks for land area and seed quantity. Tomato Saathi then:

- estimates the harvest, and on the website the number of mandi trips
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

Days to harvest are Deshi 70, Other 75 and Hybrid 80 in both versions.

**Website harvest estimate:** plants x kg per plant x staking x watering x season, shown with a range of 12% either side.

| Item | Value |
|---|---|
| Kg per plant (open field / raised bed / polyhouse) | Hybrid 3.5 / 4.8 / 9.5; Deshi 1.8 / 2.4 / 4.5; Other 2.5 / 3.4 / 6.8 |
| Usable land | 90%, polyhouse 80% |
| Default spacing | 4 ft x 1.5 ft |
| Staking | x 1.20 (already included for polyhouse) |
| Watering | Drip x 1.15, flood x 1.00, rain only x 0.75 |
| Season | Rabi x 1.10, Kharif x 0.95, Summer x 0.85 |

**Website mandi trips:** harvest divided by the vehicle load, rounded up; per picking day when the number of pickings is given. Crated loads: Tata Ace 0.85 t, Bolero pickup 1.35 t, mini truck 2.5 t, tractor trolley 3 t, heavy truck 8.5 t; loose loading adds 12%.

**Website mandi risk:** compares a mandi's typical daily trade with your load for one day (one picking, or one vehicle load when pickings are blank). Low (Risk) is below your load, Medium below 5 times it, High 5 times or more.

**Streamlit app:** 22 tonnes per acre, 50 g of seed per acre, 5.5 harvest trips.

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
