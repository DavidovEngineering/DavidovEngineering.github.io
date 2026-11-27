# PDF Drawing Renamer

A browser-based tool for batch reviewing technical drawing PDFs and preparing consistently named files. The app extracts drawing details from the first page, lets you correct the suggestions, and downloads the original PDFs in a ZIP archive under the reviewed names.

## Features

- Add multiple PDF files by browsing or dragging and dropping.
- Extract drawing number, revision, and drawing title from embedded PDF text.
- Use OCR on the lower portion of the first page when details are missing.
- Review and edit extracted values and suggested filenames before downloading.
- Choose from three filename orders:
  - Drawing number, revision, title
  - Drawing number, title, revision
  - Revision, drawing number, title
- Avoid duplicate names in the ZIP by adding a numbered suffix.
- Process PDF contents in the browser; the PDFs are not uploaded to an application server.

## Run locally

This is a static web app and does not require a build step or package installation. Because it loads PDF.js, Tesseract.js, and JSZip from CDNs, an internet connection is needed when opening the app.

1. Open a terminal in the project folder.
2. Start a local web server, for example:

   ```powershell
   python -m http.server 8000
   ```

3. Open [http://localhost:8000](http://localhost:8000) in a browser.

Serve the page over HTTP rather than opening `index.html` directly, so PDF.js can load its worker correctly.

## Use

1. Add one or more PDF drawings.
2. Select **Read title blocks** and wait for processing to finish.
3. Review the drawing number, revision, title, and confidence shown for each file.
4. Correct any extracted values and edit the suggested filename as needed. Changing a detail updates the suggested name unless you have edited that name directly.
5. Select the preferred filename order, then choose **Download ZIP**.

The ZIP contains the original PDF data; it does not modify or re-render the drawings.

## Project files

- `index.html` — app layout and CDN-loaded libraries.
- `app.js` — file handling, PDF text extraction, OCR, filename suggestions, and ZIP creation.
- `styles.css` — responsive styling.
- `23-037-0500.pdf`, `23-037-1000.pdf`, `23-037-300.pdf` — sample drawings.

## Extraction notes

The app checks the first page only. It prioritizes embedded PDF text and uses OCR as a fallback for missing fields. Title block layouts vary, so extraction and confidence are suggestions rather than guarantees; always verify the results before downloading. OCR may take longer on large or scanned pages.

Confidence is a heuristic based on whether a value was found in PDF text, OCR, or the original filename. It is not a measurement of engineering correctness.
