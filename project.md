# Project log: Tomato Saathi

The work history of this project: what was done, why, what went wrong and what is still open.

## Timeline

| Date (2026) | Work |
|---|---|
| 11 Aug | Repository created |
| 29 Oct | Raw APMC datasets downloaded |
| 4 Nov | Datasets merged, tomato data cleaned |
| 5 Nov | Model artifacts and first Streamlit app uploaded and refined |
| 13 Nov | Live government prices added; sidebar inputs redesigned several times |
| 25 Nov | Planner simplified to a 30-day planting scan; live feed fixes |
| 10 Dec | Code review, static website built and published, then redesigned as a mobile app |

Data work and model training were done in three Kaggle notebooks, which are not part of this repository.

## 1. Merging the datasets

**Goal:** one continuous dataset from two sources with different columns. The old file covers 2021-01-01 to 2025-10-26, the new one 2025-10-27 to 2026-05-31.

| Challenge | Decision |
|---|---|
| Same fields had different names (`report_date`/`date`, `market_center`/`market_center_name`) | Renamed to one scheme |
| Columns present in only one source (`grade`, `category`, `year_of_establishment`, `commodity_id`, `commodity_type`, `origin`) | Dropped. Filling them for the other period would have meant inventing data |
| Market codes were reused across states and mixed 4 and 5 digits | Dropped the codes and used market names |
| The new source added " Apmc" to 2,028,522 market names | Removed the suffix so names match the old source |
| Spelling variants such as `Badepalli`/`Badepally` and `... VFPCK` | Mapped to the most common name within the same state and code |

Result: 26,504,208 rows.

## 2. Cleaning the tomato data

| Step | Reason | Rows left |
|---|---|---|
| Keep tomato only | Project scope | 1,056,832 |
| Keep modal price within min-max range | Remove invalid entries | 1,056,379 |
| Remove zero arrivals | No real trade | 1,056,342 |
| Remove prices below ₹100 per quintal | Likely per-kg rates entered as per-quintal | 1,054,498 |
| Remove exact duplicates | Repeated records | 1,054,426 |
| Remove prices above ₹20,000 per quintal | Outliers | 1,053,800 |

Other decisions:

- **Target:** `modal_price`, not `max_price`. The maximum is often paid for only a few top-quality crates and would mislead farmers.
- **Missing targets:** dropped, not filled with a mean, to keep seasonal peaks real.
- **Varieties:** six labels reduced to three. `Sankar` became Hybrid, `Local` became Deshi, `Tomato` became Other.
- **State names:** fixed `And`/`and` differences that created 34 states instead of 32.
- **District names:** standardised by district code. Group by state and district together, because some district names exist in two states.
- **Latitude and longitude:** dropped for now. They would be needed for maps or weather data.

**Note:** the notebook describes 4 bad price rows, but the filter removed 453. The likely cause is rows with a missing `max_price`, which fail the range comparison.

## 3. Modelling

**Split by date**, so the model is never trained on the future: 70% training (2021-01-01 to 2025-01-02), 20% validation (to 2025-11-25), 10% test (to 2026-05-31).

| Model | Validation MAE (₹/quintal) | Validation R² |
|---|---|---|
| Predict the mean | 1,018.71 | -0.05 |
| Ridge regression | 839.16 | 0.22 |
| HistGradientBoosting | 815.37 | 0.17 |
| LightGBM | 808.63 | 0.18 |

Tuned LightGBM (63 leaves, 250 trees, learning rate 0.08) was chosen. **Test result:** MAE ₹906.66, RMSE ₹1,301.33, R² 0.157, WAPE 36.33%. Ridge scored MAE ₹976.40 on the same test data.

**Bug found later:** the notebook reports tuning improving validation MAE from ₹808.63 to ₹549.05. This is not real. The search refits the best model on training and validation data together, then scores it on that same validation data. Only the test figures should be quoted.

## 4. Streamlit app history

| Change | Detail |
|---|---|
| First version | Two modes: target harvest date, or planting today. Truck load entered in tonnes |
| Plain language | Mode names rewritten for farmers |
| Safe markets first | Mandis too small for the load are ranked lower |
| Live prices | Added the data.gov.in feed, with the key kept in Streamlit secrets |
| Load input | Tried land area, plant count, crates and vehicle type before settling on land area plus seed grams |
| 180 days to 30 days | The planting search window was narrowed |
| Window starts tomorrow | Planting the same day is not practical |
| Units | Prices changed from per quintal to per kg and per tonne, which farmers read more easily |
| Seeds affect yield | Too few seeds now reduce the planted area; extra seeds add nothing |
| Indian number format | Amounts shown as 2,13,840 |

### Bugs fixed

| Bug | Fix |
|---|---|
| A refactor replaced the model's input features with `arrival_week` and `arrival_month`, which the model does not use | Restored the original features |
| Live prices were shown per quintal while the app moved to per kg | Divided by 100 |
| A confusing leftover `if False` expression in the date fallback | Simplified |
| The badge said the government API was connected whenever a key existed | The badge now reflects a real response |
| A slow government API could delay the page | Shorter connect and read timeouts |
| Land area could only change in steps of 0.25 acre | Steps of 0.01 |

## 5. Static website (10 December)

**Goal:** the same features as the app, open to anyone, without a Python server.

| Challenge | Decision |
|---|---|
| A static site cannot run Python | Exported the LightGBM trees to JSON and evaluate them in JavaScript |
| A static site cannot hide an API key | A scheduled GitHub Actions job fetches prices and publishes only the results |
| The website must match the app | Compared against a Python version of the app's logic: 1,010 test cases and 369,360 predictions with 0 mismatches |
| Stacked chart bars looked like summed prices | Bars for the three varieties sit side by side |
| Users could mistake estimates for promises | Added the average error under the recommendation |
| Headless Edge produced no output during testing | Tested with headless Chrome |

The existing app files were not changed; the website lives in `website/`.

## 6. Website redesign (10 December)

**Goal:** make the website look like a mobile app, following a Figma design for a farmer assistant.

| Challenge | Decision |
|---|---|
| The design was a prototype with sample data (weather, pest scan, insurance claims) | Used its look only. Features without real data were left out |
| The design was built in React | Rebuilt with plain HTML, CSS and JavaScript, so no build step is needed |
| Much of the text was 7-9px | Enlarged for reading on a phone |
| Farmers read different languages | English, Hindi and Marathi. State, district and mandi names stay in English |
| "Maximum expected earning" overstated certainty | The website now says "Estimated earning" and shows the average error first |

**Bug fixed:** the district "North and Middle Andaman" showed no data. Its name has a trailing space in the dataset, and the dropdown removed it.

The calculation code was not changed. All 505 state and district choices were checked.

## 7. Open issues

### Model
- [ ] Accuracy is low. The average error (about ₹9 per kg) can be as large as the predicted price itself.
- [ ] The year is ignored, so a given date gets the same forecast every year. Add trend and recent-price features.
- [ ] 13 mandi names exist in more than one state and share one average price and volume.
- [ ] Some mandis have no training history and fall back to the overall average.
- [ ] 1,566 rows repeat the same date, mandi and variety.
- [ ] Some districts keep older names, for example Faizabad instead of Ayodhya.
- [ ] Redo tuning so that validation scores are honest.

### App and website
- [ ] The Streamlit app still says "maximum expected earning", which promises more than the model supports.
- [ ] Have a native speaker check the Hindi and Marathi text.
- [ ] Trim the trailing space from district names in the data at the next retraining.
- [ ] The Streamlit chart still stacks the three varieties.
- [ ] Package versions in `requirements.txt` are not pinned.
- [ ] Add `DATA_GOV_API_KEY` to the repository secrets so the website shows government prices, then confirm the fetch works from GitHub.
- [ ] Add the website to Google Search Console.

### Maintenance
- GitHub pauses scheduled workflows after 60 days without repository activity.
- After retraining, re-export the website model (see `website/README.md`).
