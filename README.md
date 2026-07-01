# Network Printer Web App

A single Node.js application for finding locally available printers, uploading a PDF or image, and submitting it to a selected printer without permanent file storage.

## Requirements

- Node.js 18+
- macOS or Linux with CUPS tools available: `lp` and `lpstat`
- At least one printer installed locally to actually print

## Run

```sh
npm install
npm start
```

Open `http://localhost:3000`.

To use a different port:

```sh
PORT=4217 npm start
```

## Deployment

Do not deploy this MVP to Vercel for real printing. Vercel runs the server in the cloud, outside your local network, so it cannot discover LAN printers, call your machine's `lpstat`, or submit jobs through your local CUPS setup.

Run it on a computer that is on the same network as the printer, then open that computer's local URL from other devices on the LAN.

## Notes

- `GET /api/printers` returns installed CUPS printers plus IPP printers discovered with Bonjour.
- `POST /api/print` accepts a `printerId` and a PDF or image file.
- Print requests run through a small in-memory queue, so jobs are submitted one at a time.
- Network-discovered printers are shown in the UI, but printing is enabled only for printers installed in CUPS.
- Uploaded PDFs/images are kept in memory only for the lifetime of the request and piped directly to `lp`.
- This is intended to run on a machine in the same local network as the printers. Serverless hosting platforms cannot access your LAN printers or local CUPS setup.
