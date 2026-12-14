# ShelfMon (Shelf Monitor)

ShelfMon helps shoppers know if a grocery price is fair before they pay. Scan a price tag, and it compares the price with the DTI suggested retail price (SRP) for the same pack size. It also shows when a pack got smaller.

**Course:** Applications Development and Emerging Technologies (BSIT III-B)
**Proponents:** Clint Mark S. Aquino & Dale Villas

## Who uses it

| User | What they can do |
|---|---|
| Guest | Scan and check prices without an account |
| Customer | Also see their own scans and whether each was approved |
| Store owner | Say if shelf prices scanned at their own store are right or wrong |
| Admin | Approve or reject any price, add new products to the list, undo a decision and manage users |

A scanned price is only shown to other shoppers after it's approved. A store owner can't reject a price, only dispute it, so a store can't hide a true high price. Prices that look like mistakes, and products that aren't in the list, always need an admin.

## How it works

| Question | Method | File |
|---|---|---|
| Where is the tag? | Image processing: find the barcode, zoom in, even out the light and separate the small raised centavos | `frontend/src/lib/tag.js` |
| What does the tag say? | OCR with Tesseract, in the browser. The photo never leaves the device. | `frontend/src/lib/ocr.js`, `backend/services/tag_reader.py` |
| Which product is it? | TF-IDF (groups of letters) and cosine similarity | `backend/services/catalog.py` |
| Is the price fair? | Rule: at or below the DTI price for the same size | `backend/services/price_check.py` |
| Did the pack shrink? | Rule: 3% to 30% smaller than before | `backend/services/catalog.py` |
| Is the price odd? | Isolation Forest, Z-score and IQR | `backend/ml/anomaly_detector.py` |
| What is the shopper asking? | TF-IDF and logistic regression, trained on our own example questions | `backend/ml/helper_model.py` |

No generative AI is used.

We also trained a model (Random Forest and Ridge) to estimate a product's price. On products it hadn't seen, its typical error was 15.9%, while a simple category average got 12.7%. The app doesn't use it. The results are on the `/model` page.

Approved shelf scans are added each time it's trained again (`python -m ml.train_model` in the backend folder, with `--online` to use the live website's scans). All scans of one pack count once, at their middle price, and scans never score the model.

## Shopping helper

The helper (`/app/ask`) picks a topic, then answers from the price data or from an answer we wrote. It never writes its own answers, and questions aren't saved. To teach it more:

1. Add questions to `backend/data/helper_questions.csv`. For a new topic, add at least 5 questions, then write its answer in `backend/data/helper_answers.csv`.
2. In the backend folder, run `python -m ml.train_helper`. It finds mistakes in the files and shows the test scores.

The running app learns the changes when the files are saved. Don't copy questions from `helper_test_questions.csv`, because they're only for the final test.

## Data

- `backend/data/dti_srp_history.csv`: suggested prices from five DTI bulletins, 2022 to 2026. The PDFs are in `backend/data/dti_bulletins/`.
- `backend/data/sm_markets_prices.csv`: prices copied by hand from SM Markets online, SM City Cebu.

- `products` table in the database: products an admin added from a shopper's scan. On the Review prices page, the admin matches the scan to a product in the list, or adds it with a name, size and category. Undoing that approval takes the product out again.

The app never draws a new icon. `frontend/src/lib/packs.js` picks one of the drawings in `frontend/src/components/PackIcon.jsx` from the product's category. Other categories get a plain box.

Products without a DTI price are marked "No DTI price" and are never called fair or overpriced.

## Run it

You need Python 3.12 and Node.js. Install once:

```powershell
cd backend
python -m pip install -r requirements.txt
cd ../frontend
npm.cmd install
```

Then start both parts. In VS Code, press `Ctrl+Shift+P`, choose **Tasks: Run Task**, then **Start Full ShelfMon Stack**. Or use two terminals:

```powershell
cd backend
python -m uvicorn main:app --port 8000 --reload
```

```powershell
cd frontend
npm.cmd run dev
```

Open http://localhost:5173.

### Make the first admin

```powershell
cd backend
python create_admin.py
```

This also resets the password of an existing account and makes it an admin. Store owners sign up as customers, then an admin changes their role on the Users page.

### Run the tests

```powershell
cd backend
python -m unittest test_accounts test_scans test_catalog test_price_check test_products test_training test_helper
```

## Put it online

The website runs on Vercel, the backend on Render, and accounts and scans are saved in a Neon PostgreSQL database. Render's free plan erases files when it restarts, so the SQLite file is only for laptops.

1. **Neon:** create a project in the same region as the Render service, then copy its connection link. The link holds a password, so never put it in Git.
2. **Render:** uses `render.yaml`. Set `DATABASE_URL` to the Neon link. The tables are made by themselves.
3. **Vercel:** set the root directory to `frontend` and the production branch to the one you want online. `frontend/vercel.json` sends `/api` to the backend, so change the address there if the Render service changes. Leave `VITE_API_URL` unset.
4. **Check:** open `/api/health` on the backend. It should say `"database": "online"`.
5. **Make the online admin** from your laptop, in the backend folder. It asks for the Neon link and keeps it hidden:

   ```powershell
   python create_admin.py --online
   ```

The live camera only works on `https://` or `localhost`. Free services sleep when unused, so the first visit can take about a minute.

ShelfMon is a student project and isn't affiliated with DTI or SM Markets.
