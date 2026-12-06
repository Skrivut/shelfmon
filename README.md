# ShelfMon: Gamified AI & ML Retail Price & Shrinkflation Tracker

**Course:** Applications Development and Emerging Technologies (BSIT III-B)  
**Proponents:** Clint Mark S. Aquino & Dale Villas  

---

## 1. System Architecture & Machine Learning Pipeline

ShelfMon combines **Multimodal Vision AI** with **3 local `scikit-learn` Machine Learning models** so your team can demonstrate real, explainable ML algorithms—not just an external API call:

1. **Product SKU Matcher (`backend/ml/sku_matcher.py`)**
   - **Algorithm:** `TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4))` + `cosine_similarity`
   - **Why it matters:** OCR and voice transcripts often produce abbreviations or typos (e.g., `"LM Pancit Canton Chili 60g"` or `"Neskafe Creamy Wite"`). Character n-gram TF-IDF matches noisy text to canonical SKUs so historical price & weight tracking stays accurate.
2. **Outlier & Spam Filter (`backend/ml/anomaly_detector.py`)**
   - **Algorithm:** `IsolationForest(contamination=0.12)` + **Z-Score** + **IQR (Interquartile Range)**
   - **Why it matters:** Crowdsourced apps fail when trolls submit fake entries (e.g., ₱999 instant noodles). Submissions with `|Z| >= 3.5` or extreme median deviation are rejected before corrupting public averages, while moderate price spikes (`|Z| >= 2.0` / Isolation Forest `-1`) are flagged as anomalies.
3. **Shrinkflation Detector & Price Forecaster (`backend/ml/shrinkflation_forecaster.py`)**
   - **Algorithm:** Weight-drop ratio check (`>= 3%` drop vs SKU baseline) + `LinearRegression` (Ordinary Least Squares)
   - **Why it matters:** Computes unit price (`₱/g` or `₱/mL`), catches hidden shrinkflation (e.g., 80g → 60g), and fits Linear Regression over timestamped logs to project the **30-day unit-price trend** and R² score.
4. **Multimodal Vision & Voice Parser (`backend/services/vision_ocr.py`)**
   - Uses **Google Gemini 2.5 Flash** (`responseMimeType: application/json` + `responseSchema`) when `GEMINI_API_KEY` is set in `backend/.env`, with a zero-crash offline/demo fallback if running without a key.
5. **Procedural ShelfDex Engine (`backend/services/creature_generator.py`)**
   - Synthesizes deterministic Skannerz-inspired SVG creatures based on product category, store tier, and shrinkflation/anomaly state (spawning rare **Shrinkflation Mutant** variants when net weight drops).

---

## 2. Running in Visual Studio Code

1. Open the `shelfmon` folder in **Visual Studio Code** (`File -> Open Folder...`).
2. Install backend dependencies (one time):
   ```powershell
   cd backend
   python -m pip install -r requirements.txt
   ```
3. Install frontend dependencies (one time):
   ```powershell
   cd frontend
   npm.cmd install
   ```
4. Run both servers from VS Code:
   - Press **`Ctrl+Shift+P`** → **`Tasks: Run Task`** → **`Start Full ShelfMon Stack`**
   - Or run in two VS Code terminals:
     - Terminal 1 (`backend/`): `python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload`
     - Terminal 2 (`frontend/`): `npm.cmd run dev`
5. Open `http://localhost:5173` on your laptop, or open the **Network URL** shown by Vite (e.g. `http://192.168.x.x:5173`) on your phones!

---

## 3. Presenting on Phones in Front of the Class

- **HTTPS Note for Camera:** Mobile browsers allow live `getUserMedia` video streams only over `https://` (when deployed on **Vercel** + **Render**). On local Wi-Fi `http://`, tap **"Phone Camera / Photo"** (which triggers your phone's native camera app cleanly) or use **"Demo Presets"** / **"Voice / Tap"**!
- **Recommended 10–15 Minute Demo Flow:**
  1. **Compare Tab:** Search *Lucky Me! Pancit Canton* and tap it to show the 80g → 60g shrinkflation chart and 30-day Linear Regression forecast.
  2. **Scan Tab → Demo Presets (or Live Camera):**
     - Run the *60g Shrinkflation* scan → show TF-IDF matching `"LM Pancit Canton"` and spawning a **Shrinkflation Mutant** in ShelfDex.
     - Run the *Spam Guard (₱999)* scan → show **Isolation Forest + Z-Score** rejecting the troll entry!
  3. **ShelfDex Tab:** Show the collected procedural SVG creature cards and Mutant filter.
  4. **ML Lab Tab:** Show the professor live `scikit-learn` pipeline metrics, R² slopes, and anomaly audit logs.

---

## 4. Cloud Deployment (Vercel + Render)

1. **Backend on Render:**
   - Push this repo to GitHub (`.gitignore` excludes `.env` and `shelfmon.db`).
   - Create a Web Service on Render using `render.yaml` (`rootDir: backend`).
   - Add `GEMINI_API_KEY` in Render Environment Variables.
2. **Frontend on Vercel:**
   - Import the repo in Vercel with `Root Directory = frontend`.
   - Set `VITE_API_URL=https://your-render-service.onrender.com`.
   - Deploy! Vercel gives you instant **HTTPS** for live phone camera scanning.
