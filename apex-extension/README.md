# APEX Assist — assisted-apply browser extension (P2)

Autofills job/internship/hackathon application forms from your APEX profile and the
tailored context of a tracked application. **It never submits** — every fill is
highlighted amber for you to review, and the submit click is always yours.

## How it works

- **popup** — pick which tracked application to fill against (or "profile only"),
  hit *Fill this page*. Also links the tailored PDF for upload fields.
- **content script** — extracts visible form fields (text/email/tel/url inputs,
  textareas, selects, radio groups) with their labels, applies returned values
  React-safely (native setter + input/change events), highlights what it filled.
- **background worker** — the only component that talks to the APEX server
  (`http://localhost:3000` by default; host_permissions make it CORS-exempt).
- **server** — `POST /api/fill` maps fields → truthful values (cheap-tier LLM, hard
  no-guessing rules: unknown answers stay empty, selects must match an option).
  Every fill is logged to the Event audit trail.

## Install (once)

```bash
cd apex-extension
npm install
npm run build        # → dist/
```

1. Chrome → `chrome://extensions` → enable **Developer mode** (top right).
2. **Load unpacked** → select `apex-extension/dist`.
3. Make sure the APEX app is running (`npm --prefix ../apex run dev`).
4. Open **Connection** in the popup, set the APEX URL and the same passcode as
   `APEX_PASSCODE`, then click **Save + reconnect**. The background worker sends
   it only as the `x-apex-key` request header.

## Use

Open a hackathon/internship/job application form → click the APEX Assist icon →
choose the matching tracked application → **Fill this page** → review every field
(amber outline = filled by APEX) → submit yourself.

## Test locally

The APEX app serves a realistic mock form at
`http://localhost:3000/mock/hackathon-form.html` — use it to try the extension
without touching a real application. (The same page powers the automated fill test.)
