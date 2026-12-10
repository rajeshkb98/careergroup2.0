# Career Group 2.0 – Phase 2 & Phase 3 Automation

This package adds a **separate, additive automation layer** to the uploaded Career Group 2.0 website. The existing homepage, CSS, JavaScript, admin panel, `jobs.json`, and `site.json` are carried forward unchanged. The original 16 job records are retained.

## What is included

- `automation/sources.json` – enabled official All-India, Madhya Pradesh, and selected other-state recruitment authority homepages.
- `automation/collect_notices.py` – checks configured sources, finds same-domain recruitment/notice links, extracts PDF/HTML text, optionally uses the OpenAI API to draft structured fields, deduplicates, and appends records to `pending_jobs.json`.
- `.github/workflows/job-automation.yml` – scheduled GitHub Action every three hours (UTC) plus manual run.
- `automation-review.html` – browser-based manual review screen. It lets you edit extracted fields, approve and publish a job to the existing `jobs.json`, or reject a notice.
- `pending_jobs.json` – starts as an empty JSON array.

**Important:** Collection does not publish jobs. New records remain `status: pending` until a human checks the official notice and clicks **Approve & publish**. Unverified values are intentionally left blank or marked uncertain.

## 1. Upload to your existing GitHub repository

1. Download and unzip this package.
2. Open your existing repository: `https://github.com/rajeshkb98/careergroup2.0`.
3. Upload/replace the website root files from this package. The website files are named with their normal repository names (`index.html`, `app.js`, `jobs.json`, etc.); this removes the `(1)` suffix that was added to uploaded filenames in ChatGPT.
4. Ensure the `.github/workflows/job-automation.yml` file is included. GitHub may hide dot-folders in some file pickers; use GitHub Desktop or the Git command line if needed.
5. Do not upload this package into a nested folder. The workflow, `jobs.json`, and `pending_jobs.json` must be at the paths shown here.

The website front-end files and existing job data are preserved; the automation page is a new page at `/automation-review.html`.

## 2. Enable GitHub Actions

1. In the repository, open **Settings → Actions → General**.
2. Under Workflow permissions, select **Read and write permissions** and save.
3. Open **Actions** and enable workflows if GitHub prompts you.
4. Open **Career Group 2.0 – Notice Collection** and choose **Run workflow** once to test.
5. The scheduled run uses `0 */3 * * *` (every 3 hours UTC). GitHub can delay scheduled runs during busy periods; it is not a guaranteed exact-minute scheduler.

## 3. Optional AI extraction secret

The collector works without an AI key, but then creates conservative, low-confidence drafts from the notice text. For better structured extraction:

1. Create an API key in your OpenAI API account.
2. In GitHub go to **Settings → Secrets and variables → Actions → New repository secret**.
3. Name it `OPENAI_API_KEY` and paste the key as its value.
4. Do not put the key in `sources.json`, website JavaScript, HTML, or a public GitHub file.

The workflow uses `gpt-4.1-mini` by default. You can change `OPENAI_MODEL` in the workflow. AI output is a draft only and must be checked against the linked official notice.

## 4. Configure source coverage

Edit `automation/sources.json` to enable/disable authorities or add official public recruitment pages. The initial configuration covers:

- All India: SSC, UPSC, IBPS, SBI Careers, Railway Recruitment Board, India Post GDS, Employment News.
- Madhya Pradesh: MPESB, MPPSC, MP Police.
- Other states: UPPSC, BPSC, RPSC, HPSC, OPSC, GPSC, TNPSC, KPSC, Kerala PSC, MPSC Maharashtra, WBPSC, HSSC, UKPSC, JPSC, CGPSC.

The collector only follows matching links on the same official domain as the configured page. Some authorities render notices through JavaScript, use CAPTCHA, or change their page layout; those sites may need a source-specific adapter or manual source update. It does not bypass CAPTCHA, login walls, or access restrictions. Respect each website's terms, robots rules, and reasonable request rates.

## 5. Review and publish notices manually

1. Wait for a scheduled run or trigger the workflow manually.
2. Open your GitHub Pages site at `https://rajeshkb98.github.io/careergroup2.0/automation-review.html` (adjust if your Pages URL differs).
3. Enter owner `rajeshkb98`, repository `careergroup2.0`, branch `main`, and a fine-grained GitHub token.
4. Create the token with repository access limited to this repository and **Contents: Read and write** permission. Do not use a broad classic token if a fine-grained token is available.
5. Click **Load review queue**. Open each original notice, verify dates, fees, eligibility, vacancies, links, and edit the draft.
6. Click **Approve & publish** only after verification. The tool appends the job to the existing `jobs.json` array and marks the queue item approved. **Reject** marks the item rejected.
7. The public site reads `jobs.json`; allow GitHub Pages a short time to update.

The review page keeps the token only in JavaScript memory for the current tab; it does not write it to LocalStorage. Close the tab to discard it. The token is still a powerful credential while the tab is open, so never use a shared/public computer and revoke it if exposed.

## 6. Test locally (optional)

From the repository root:

```bash
python -m pip install -r automation/requirements.txt
python automation/collect_notices.py
```

To enable AI locally, set `OPENAI_API_KEY` in your shell environment before running the script. The script modifies only `pending_jobs.json`; it never edits `jobs.json`.

## Important limitations and safeguards

- This is an official-source monitor, not a guarantee that every notice on every website will be detected. JavaScript-heavy pages may require custom adapters.
- A source homepage may link to old notices; review the publication/closing dates before approval.
- AI extraction is fallible. Treat every field as unverified until compared with the original PDF/notice.
- This workflow intentionally does not auto-publish, auto-apply, or bypass access controls.
- The existing admin panel's GitHub publishing configuration is separate from this review tool. For security, consider removing/revoking any GitHub token previously saved in the admin panel's browser LocalStorage and use the limited fine-grained token only when needed.
- GitHub Pages is static hosting; the collector runs in GitHub Actions, not in a visitor's browser.
