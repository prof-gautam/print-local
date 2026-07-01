# Network Printer Web App (MVP)

## Overview

A lightweight web application that allows users on the same local
network to discover public printers, upload a PDF, and print it.

The goal is to keep everything in a **single application** with no
separate frontend or backend services.

------------------------------------------------------------------------

## Goals

-   Discover printers on the local network
-   Display available printers
-   Upload PDF files
-   Print to a selected printer
-   Temporary file storage
-   Simple, fast, and easy to deploy

------------------------------------------------------------------------

## Architecture

``` text
                Browser
                    │
                    ▼
         Single Node.js Application
        ┌──────────────────────────┐
        │ Web UI                   │
        │ REST API                 │
        │ Printer Discovery        │
        │ Print Service            │
        └──────────────────────────┘
                    │
      ┌─────────────┴─────────────┐
      ▼                           ▼
  IPP / mDNS Discovery       PDF Upload
                    │
                    ▼
            Network Printers
```

------------------------------------------------------------------------

## Tech Stack

  Component           Technology
  ------------------- -------------------------
  Runtime             Node.js
  Web Framework       Express
  UI                  HTML + CSS + JavaScript
  File Upload         Multer
  Printer Discovery   bonjour-service
  Printing            ipp or `lp`

------------------------------------------------------------------------

## Features

-   Find printers on the LAN
-   Show printer name and IP
-   Upload PDF
-   Select printer
-   Print document
-   Delete uploaded files after printing

------------------------------------------------------------------------

## API

### GET /api/printers

Returns discovered printers.

### POST /api/print

Uploads a PDF and prints it.

Request: - printerId - file (PDF)

Response: - success - job status

------------------------------------------------------------------------

## Folder Structure

``` text
network-printer/
│
├── server.js
├── package.json
├── public/
│   ├── index.html
│   ├── style.css
│   └── app.js
├── uploads/
└── README.md
```

------------------------------------------------------------------------

## User Flow

1.  Open the web app.
2.  Click **Find Printers**.
3.  Select a printer.
4.  Upload a PDF.
5.  Click **Print**.
6.  Receive a success or error message.

------------------------------------------------------------------------

## Future Improvements

-   User authentication
-   Print queue
-   Multiple copies
-   Duplex printing
-   Page range selection
-   Print history
-   Multiple printer support
-   Admin dashboard

------------------------------------------------------------------------

## MVP Success Criteria

-   Discover printers on the network.
-   Upload a PDF.
-   Print successfully to a selected printer.
-   Keep the application as a single deployable Node.js project.
