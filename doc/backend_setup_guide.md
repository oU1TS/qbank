# oU1TS QBank — Complete Backend & Deployment Setup Guide

This guide walks you step-by-step through setting up:
1. **Dedicated Gmail, Google Drive, Google Form & Google Sheet**
2. **Google Cloud Console (GCC)** for the read-only Google Sheets API v4 key (can be done on your **main Gmail** or the **new Gmail**)
3. **Google Apps Script Web App** for authenticated custom uploads, auto-sorting into Drive, Google Form logging, moderator approvals, and CORS-safe ZIP downloads
4. **Central Supabase Auth** (shared with `ou1ts.github.io`)
5. **Legacy Drive QBank Migration**
6. **CI/CD Deployment** (GitHub Pages / Netlify)

---

## Step 1: Dedicated Gmail & Google Drive Setup

1. Create a dedicated Gmail account (e.g., `ou1ts.qbank@gmail.com`).
2. Open **Google Drive** on that account and create:
   - `oU1TS-QBank-Storage/`
     - `Archive/` *(copy its Folder ID from the URL: `https://drive.google.com/drive/folders/<ROOT_FOLDER_ID>`)*
3. Set `Archive/` sharing to **Anyone with the link → Viewer** (optional; the bridge script also sets `Viewer` per uploaded file).
4. **Legacy QBank Drive:** Open your old manually-sorted QBank Drive folder on whichever account owns it and share it with `ou1ts.qbank@gmail.com` as **Viewer**.

---

## Step 2: Create the Google Form & Linked Google Sheet

1. On the **dedicated Gmail**, go to [forms.google.com](https://forms.google.com) and create a new form titled **`oU1TS QBank Submissions`**.
2. Add **Short Answer** (or Paragraph for Custom Details) questions with these **exact titles** so `scripts/apps-script-bridge.gs` maps every field automatically:
   1. `Submission ID`
   2. `Uploader Name`
   3. `Uploader Student ID`
   4. `Uploader Email`
   5. `Question Type`
   6. `Department`
   7. `Semester`
   8. `Batch`
   9. `Course Code`
   10. `Course Title`
   11. `Section`
   12. `Custom Details` *(Paragraph)*
   13. `Drive File ID`
   14. `Drive View URL`
   15. `File Size`
   16. `Verification Status`
   17. `Source`
   - Copy the Form ID from its edit URL: `https://docs.google.com/forms/d/<FORM_ID>/edit`.
3. In the Form, click **Responses → Link to Sheets → Create a new spreadsheet** (`oU1TS_QBank_Master`).
   - Copy the Sheet ID from its URL: `https://docs.google.com/spreadsheets/d/<SHEET_ID>/edit`.
4. Open `oU1TS_QBank_Master` → **`Form Responses 1`** tab and verify the columns are `A` through `T`:
   - `A`: Timestamp (auto)
   - `B–Q`: The 16 form fields above (`Q` = `Verification Status`, `T` = `Source` — if `Source` landed in `R`, add two columns `Verified By` (`R`) and `Verified At` (`S`) before `Source` (`T`), or keep `A:T` aligned with `scripts/apps-script-bridge.gs`).
5. Click **Share** on `oU1TS_QBank_Master` → **Anyone with the link → Viewer** so the frontend can read verified/unverified entries via Google Sheets API v4.

---

## Step 3: Google Cloud Console (GCC) Setup (Main Gmail or New Gmail)

> [!TIP]
> You can create the GCC project under your **existing/main Gmail** even though the Sheet and Drive live on the **new dedicated Gmail**—as long as the Sheet is shared as *"Anyone with the link: Viewer"*.

1. Go to [console.cloud.google.com](https://console.cloud.google.com/) and create a new project (e.g., `ou1ts-qbank-api`).
2. Go to **APIs & Services → Library**, search for and enable:
   - **Google Sheets API**
   - *(Optional)* **Google Drive API**
3. Go to **APIs & Services → Credentials → Create Credentials → API Key**.
4. Click **Edit API Key** and restrict it:
   - **Application restrictions:** `Websites` (HTTP referrers) → add your domains:
     - `https://*.github.io/*`
     - `https://*.netlify.app/*`
     - `http://localhost:*/*` (remove or keep for local dev)
   - **API restrictions:** `Restrict key` → select **Google Sheets API**.
5. Save the key as `GSHEET_API_KEY`.

---

## Step 4: Deploy the Google Apps Script Web App

> [!IMPORTANT]
> Deploy this from the **new dedicated Gmail** so uploaded files belong directly to that Gmail's 15 GB Drive quota (avoiding personal-Drive Service Account `0 GB` quota errors).

1. Open `oU1TS_QBank_Master` on the dedicated Gmail → **Extensions → Apps Script**.
2. Paste the contents of [`scripts/apps-script-bridge.gs`](../scripts/apps-script-bridge.gs) into `Code.gs` and save.
3. Click **Project Settings (gear icon) → Script Properties → Add script property** for each:
   - `ROOT_FOLDER_ID`: Your `Archive` folder ID from Step 1
   - `SHEET_ID`: Your `oU1TS_QBank_Master` Sheet ID from Step 2
   - `FORM_ID`: Your Google Form ID from Step 2
   - `SUPABASE_URL`: Your central Supabase URL (from `ou1ts.github.io`)
   - `SUPABASE_ANON_KEY`: Your central Supabase Anon Key
   - `MODERATOR_EMAILS`: Comma-separated list of moderator emails (optional; users with `'qbank_mod'` in Supabase `profiles.project_tags` are also recognized)
4. Click **Deploy → New deployment**:
   - Type: **Web app**
   - Execute as: **Me** (`ou1ts.qbank@gmail.com`)
   - Who has access: **Anyone**
5. Authorize permissions when prompted and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`) as `UPLOAD_API_URL`.

---

## Step 5: Central Supabase Auth & Database (`ou1ts.github.io`)

1. Use the **same Supabase project** configured in `ou1ts.github.io` (so students log in with one oU1TS account across all initiatives).
2. In **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**, add:
   - Your production QBank URL (e.g., `https://ou1ts.github.io/qbank/` or custom domain)
   - `http://localhost:5500/` / `http://127.0.0.1:5500/` (for local testing)
3. **Moderator Access:** In Supabase SQL Editor, grant moderator access to trusted reviewers by adding `'qbank_mod'` to their `project_tags`:
   ```sql
   UPDATE public.profiles
   SET project_tags = array_append(project_tags, 'qbank_mod')
   WHERE email = 'reviewer@example.com'
     AND NOT ('qbank_mod' = ANY(project_tags));
   ```

---

## Step 6: Import Legacy Manually-Sorted Drive Questions (One-Time)

1. In the dedicated Gmail's Apps Script project, add a new script file `LegacyScanner.gs` and paste [`scripts/legacy-drive-scanner.gs`](../scripts/legacy-drive-scanner.gs).
2. Replace `REPLACE_WITH_OLD_QBANK_DRIVE_FOLDER_ID` with your old QBank Drive folder ID.
3. Select `scanLegacyDriveIntoSheet` from the toolbar and click **Run**.
4. Review `Form Responses 1` in `oU1TS_QBank_Master` for any rows that need course/batch adjustments.

---

## Step 7: Connect Frontend (`env-config.js` & CI/CD)

### Local Testing
Create `env-config.js` in the repository root (already listed in `.gitignore` so secrets are never committed):

```javascript
window.__ENV = {
  SUPABASE_URL: "https://your-project.supabase.co",
  SUPABASE_ANON_KEY: "your-supabase-anon-key",
  GSHEET_ID: "your-google-sheet-id",
  GSHEET_API_KEY: "your-restricted-google-sheets-api-key",
  GSHEET_RANGE: "Form Responses 1!A2:T",
  UPLOAD_API_URL: "https://script.google.com/macros/s/your-deployment-id/exec"
};
```

### Netlify / GitHub Actions Deployment
Set the 6 environment variables above in your **Netlify Site Settings → Environment Variables** or **GitHub Repository → Settings → Secrets and variables → Actions**, and run:

```bash
node scripts/build-env.js
```

as the build command before publishing the static files.
