# GeoPermits QA Testing Tool

A 100% client-side Next.js QA testing workbench for GeoPermits migrated workflow JSON files.

## Features

- **JSON Workflow Upload**: Drag-and-drop or browse one or multiple GeoPermits workflow `.json` files (used as the sole configuration source; no database or backend required).
- **GeoPermits Form Simulator**: Reproduces the GeoPermits UI (`Parcel Search`, `Require user`, Material outlined inputs, dropdowns, radios, checkboxes, tables, signature pad, contractor selection, file uploads, conditional visibility, required-field validation, formula evaluation, and vertical stepper navigation).
- **Full End-to-End QA & Applicant Modes**: Step through applicant steps only or test the entire workflow end-to-end (including department sign-offs, fee calculation, payment simulation, permit number generation, emails, and certificates).
- **PDF Center (`MigrationHTMLTemplate`)**: Live A4/Letter preview of every print template with zoom, margin guides, logo/SAS-expiry health checks, placeholder token mapping, live HTML/CSS source editor, native browser Print/Save PDF, and client-side `.pdf` / `.html` downloads.
- **Automated QA Diagnostics**: Detects configuration errors, duplicate names, broken route targets, unreachable activities, invalid conditions/formulas, and unmapped HTML/PDF tokens, with exportable JSON, HTML, and PDF validation reports.

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser and upload any GeoPermits workflow JSON file (for example, from `reference/json/`).
