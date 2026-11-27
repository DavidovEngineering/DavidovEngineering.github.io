(() => {
    const fileInput = document.getElementById("pdfFiles");
    const dropZone = document.getElementById("dropZone");
    const results = document.getElementById("results");
    const processButton = document.getElementById("processBtn");
    const downloadButton = document.getElementById("downloadZip");
    const formatSelect = document.getElementById("filenameFormat");
    const statusText = document.getElementById("statusText");
    const statusElement = document.getElementById("status");
    const fileCount = document.getElementById("fileCount");
    const records = [];
    let nextId = 1;
    let isProcessing = false;

    if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }

    function setStatus(message, state) {
        statusText.textContent = message;
        statusElement.classList.toggle("is-error", state === "error");
        statusElement.classList.toggle("is-working", state === "working");
    }

    function setBusy(busy) {
        isProcessing = busy;
        processButton.disabled = busy || records.length === 0;
        fileInput.disabled = busy;
        dropZone.classList.toggle("is-disabled", busy);
        downloadButton.disabled = busy || !records.some((record) => record.processed && !record.error);
    }

    function addFiles(fileList) {
        if (isProcessing) return;

        const incoming = Array.from(fileList);
        const invalid = incoming.filter((file) => !file.name.toLowerCase().endsWith(".pdf"));
        const pdfs = incoming.filter((file) => file.name.toLowerCase().endsWith(".pdf"));
        let addedCount = 0;

        for (const file of pdfs) {
            const duplicate = records.some((record) =>
                record.file.name === file.name &&
                record.file.size === file.size &&
                record.file.lastModified === file.lastModified
            );
            if (!duplicate) {
                addedCount += 1;
                records.push({
                    id: nextId++,
                    file,
                    drawingNumber: "",
                    revision: "",
                    title: "",
                    filename: suggestedFilename("", "", ""),
                    confidence: null,
                    processed: false,
                    filenameTouched: false,
                    error: ""
                });
            }
        }

        fileInput.value = "";
        renderRows();
        setBusy(false);

        if (invalid.length) {
            setStatus(`${invalid.length} non-PDF file${invalid.length === 1 ? "" : "s"} skipped. Add PDF files to continue.`, "error");
        } else if (pdfs.length && !records.length) {
            setStatus("No PDF files were added.", "error");
        } else if (records.length) {
            setStatus(`${records.length} PDF${records.length === 1 ? "" : "s"} ready to read.`);
        }

        if (addedCount) {
            void processFiles();
        }
    }

    function renderRows() {
        fileCount.textContent = String(records.length);
        results.replaceChildren();

        if (!records.length) {
            const row = document.createElement("tr");
            row.className = "empty-row";
            row.innerHTML = `<td colspan="7"><div class="empty-state"><span class="empty-icon" aria-hidden="true">PDF</span><strong>Your drawing list is empty</strong><span>Upload one or more PDFs to begin.</span></div></td>`;
            results.append(row);
            return;
        }

        for (const record of records) {
            const row = document.createElement("tr");
            row.dataset.id = String(record.id);

            const fileCell = document.createElement("td");
            fileCell.className = "file-cell";
            const fileName = document.createElement("span");
            fileName.className = "original-name";
            fileName.textContent = record.file.name;
            fileName.title = record.file.name;
            fileCell.append(fileName);
            if (record.error) {
                const error = document.createElement("span");
                error.className = "row-error";
                error.textContent = record.error;
                fileCell.append(error);
            } else if (record.processed) {
                const extracted = document.createElement("span");
                extracted.className = "row-success";
                extracted.textContent = "Title block checked";
                fileCell.append(extracted);
            }
            row.append(fileCell);

            row.append(
                createTextInput(record, "drawingNumber", "e.g. 23-037-0500"),
                createTextInput(record, "revision", "e.g. A"),
                createTextInput(record, "title", "e.g. General arrangement")
            );

            const confidenceCell = document.createElement("td");
            if (record.error) {
                confidenceCell.innerHTML = '<span class="confidence confidence-error">Error</span>';
            } else if (record.confidence !== null) {
                const confidence = document.createElement("span");
                confidence.className = `confidence ${record.confidence >= 0.7 ? "confidence-high" : record.confidence >= 0.4 ? "confidence-medium" : "confidence-low"}`;
                confidence.textContent = `${Math.round(record.confidence * 100)}%`;
                confidenceCell.append(confidence);
            } else {
                confidenceCell.innerHTML = '<span class="confidence confidence-pending">Not read</span>';
            }
            row.append(confidenceCell, createTextInput(record, "filename", "Suggested PDF filename", true));

            const actionCell = document.createElement("td");
            actionCell.className = "action-cell";
            const removeButton = document.createElement("button");
            removeButton.type = "button";
            removeButton.className = "remove-button";
            removeButton.dataset.action = "remove";
            removeButton.setAttribute("aria-label", `Remove ${record.file.name}`);
            removeButton.title = "Remove file";
            removeButton.textContent = "×";
            actionCell.append(removeButton);
            row.append(actionCell);
            results.append(row);
        }
    }

    function createTextInput(record, field, placeholder, wide) {
        const cell = document.createElement("td");
        const input = document.createElement("input");
        input.type = "text";
        input.className = wide ? "table-input filename-input" : "table-input";
        input.value = record[field];
        input.placeholder = placeholder;
        input.maxLength = wide ? 180 : 120;
        input.dataset.field = field;
        input.setAttribute("aria-label", `${field === "filename" ? "Suggested filename" : field} for ${record.file.name}`);
        if (wide) input.autocomplete = "off";
        cell.append(input);
        return cell;
    }

    function suggestedFilename(drawingNumber, revision, title) {
        const parts = {
            number: drawingNumber.trim(),
            revision: revision.trim(),
            title: title.trim()
        };
        let stem;
        if (formatSelect.value === "1") {
            const drawingPrefix = [parts.number, parts.revision]
                .filter(Boolean)
                .map((part) => safeStem(part))
                .filter(Boolean)
                .join("_");
            const drawingTitle = safeStem(parts.title);
            stem = [drawingPrefix, drawingTitle].filter(Boolean).join(" ");
        } else {
            const ordered = formatSelect.value === "2"
                ? [parts.number, parts.title, parts.revision]
                : [parts.revision, parts.number, parts.title];
            stem = ordered
                .filter(Boolean)
                .map((part) => safeStem(part))
                .filter(Boolean)
                .join("_");
        }
        return `${stem || "drawing"}.pdf`;
    }

    function safeStem(value) {
        return value
            .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
            .replace(/\s+/g, " ")
            .replace(/[. ]+$/g, "")
            .trim();
    }

    function filenameForZip(value) {
        let filename = safeStem(value.trim());
        filename = filename.replace(/\.pdf$/i, "").replace(/[. ]+$/g, "").trim();
        if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(filename)) filename = `_${filename}`;
        return `${filename || "drawing"}.pdf`;
    }

    function recordForId(id) {
        return records.find((record) => record.id === Number(id));
    }

    function getPdfItems(textContent) {
        return textContent.items
            .filter((item) => item.str && item.str.trim())
            .map((item) => ({
                text: item.str.trim(),
                x: item.transform ? item.transform[4] : 0,
                y: item.transform ? item.transform[5] : 0,
                width: item.width || 0
            }));
    }

    function readLabeledValue(lines, labelPattern, valuePattern) {
        for (let index = 0; index < lines.length; index += 1) {
            const line = lines[index];
            const match = labelPattern.exec(line);
            labelPattern.lastIndex = 0;
            if (!match) continue;

            const remainder = line.slice(match.index + match[0].length).replace(/^[\s:#=_-]+/, "").trim();
            const sameLineValue = remainder.match(valuePattern);
            if (sameLineValue) return sameLineValue[0].trim();

            for (let offset = 1; offset <= 2 && index + offset < lines.length; offset += 1) {
                const nextValue = lines[index + offset].match(valuePattern);
                if (nextValue) return nextValue[0].trim();
            }
        }
        return "";
    }

    function readTitle(lines) {
        const titleLabels = /\b(?:drawing\s+title|title|description)\b/i;
        for (let index = 0; index < lines.length; index += 1) {
            const line = lines[index];
            const match = titleLabels.exec(line);
            if (!match) continue;

            const remainder = line.slice(match.index + match[0].length).replace(/^[\s:#=_-]+/, "").trim();
            if (remainder && !/^(?:block|number|no\.?|revision|rev\.?)\b/i.test(remainder)) {
                return cleanTitle(remainder);
            }
            for (let offset = 1; offset <= 2 && index + offset < lines.length; offset += 1) {
                const candidate = lines[index + offset].trim();
                if (candidate && !/^(?:drawing\s*(?:no\.?|number)|dwg|drg|revision|rev\.?)\b/i.test(candidate)) {
                    return cleanTitle(candidate);
                }
            }
        }
        return "";
    }

    function cleanTitle(value) {
        return value
            .replace(/\b(?:drawing\s*(?:no\.?|number)|dwg\.?\s*(?:no\.?|number)|revision|rev\.?)\b.*$/i, "")
            .replace(/[\s|;,:-]+$/g, "")
            .trim()
            .slice(0, 120);
    }

    function parseTitleBlock(lines, source) {
        const numberPattern = /\b(?:drawing\s*(?:no\.?|number)|dwg\.?\s*(?:no\.?|number|#)|drg\.?\s*(?:no\.?|number|#))\b/i;
        const revisionPattern = /\brevision\b/i;
        const numberValuePattern = /(?=[A-Z0-9._/-]*\d)[A-Z0-9][A-Z0-9._/-]{2,}/i;
        const revisionValuePattern = /\b[A-Z0-9]{1,2}\b/i;

        let drawingNumber = readLabeledValue(lines, numberPattern, numberValuePattern);
        let revision = readLabeledValue(lines, revisionPattern, revisionValuePattern);
        let title = readTitle(lines);
        const numberSource = drawingNumber ? source : "";
        const revisionSource = revision ? source : "";
        const titleSource = title ? source : "";
        return { drawingNumber, revision, title, numberSource, revisionSource, titleSource };
    }

    function extractFromLines(lines, file, source) {
        const extracted = parseTitleBlock(lines, source);
        const fileStem = file.name.replace(/\.pdf$/i, "");
        if (!extracted.drawingNumber && /^[A-Z0-9]+(?:[-_.][A-Z0-9]+)+$/i.test(fileStem)) {
            extracted.drawingNumber = fileStem;
            extracted.numberSource = "filename";
        }
        return extracted;
    }

    function extractFromPdfItems(items, file) {
        const labelItem = (pattern) => items.find((item) => pattern.test(item.text));
        const numberLabel = labelItem(/\bdrawing\s*(?:no\.?|number)\b/i);
        const numberCandidates = items.filter((item) =>
            /^(?=[A-Z0-9._/-]*\d)[A-Z0-9][A-Z0-9._/-]{2,}$/i.test(item.text) &&
            (!numberLabel || Math.abs(item.y - numberLabel.y) <= 14 && Math.abs(item.x - numberLabel.x) <= 130)
        );
        numberCandidates.sort((a, b) => {
            if (!numberLabel) return 0;
            return Math.hypot(a.x - numberLabel.x, a.y - numberLabel.y) -
                Math.hypot(b.x - numberLabel.x, b.y - numberLabel.y);
        });

        const revisionLabel = labelItem(/^\s*revision\s*:?$/i);
        const revisionCandidates = items.filter((item) =>
            /^[A-Z0-9]{1,2}$/i.test(item.text) &&
            !/^(?:AS|IS|NO|BY|DR|REV)$/i.test(item.text) &&
            revisionLabel &&
            Math.abs(item.y - revisionLabel.y) <= 28 &&
            Math.abs(item.x - revisionLabel.x) <= 120
        );
        revisionCandidates.sort((a, b) =>
            Math.hypot(a.x - revisionLabel.x, a.y - revisionLabel.y) -
            Math.hypot(b.x - revisionLabel.x, b.y - revisionLabel.y)
        );

        const titleLabel = labelItem(/\bdrawing\s+title\b/i);
        const titleItems = titleLabel
            ? items.filter((item) =>
                item.y < titleLabel.y - 20 &&
                item.y > titleLabel.y - 135 &&
                item.x > titleLabel.x - 100 &&
                item.x < titleLabel.x + 120 &&
                !/^(?:drawing|project|date|drawn|checked|revision|issue|scale|description)\b/i.test(item.text)
            ).map((item) => ({
                item,
                score: Math.abs(item.x - titleLabel.x) * 2 + Math.abs(item.y - titleLabel.y)
            }))
            : [];
        titleItems.sort((a, b) => a.score - b.score);
        const titleParts = titleItems.length
            ? titleItems
                .filter((entry) => entry.score <= titleItems[0].score + 30)
                .sort((a, b) => a.item.x - b.item.x)
                .map((entry) => entry.item.text)
            : [];
        const drawingNumber = numberCandidates.length
            ? numberCandidates[0].text
            : "";
        const fileStem = file.name.replace(/\.pdf$/i, "");
        const filenameNumber = /^[A-Z0-9]+(?:[-_.][A-Z0-9]+)+$/i.test(fileStem) ? fileStem : "";
        const title = cleanTitle(titleParts.join(" "));

        return {
            drawingNumber: drawingNumber || filenameNumber,
            revision: revisionCandidates.length ? revisionCandidates[0].text : "",
            title,
            numberSource: drawingNumber ? "text" : filenameNumber ? "filename" : "",
            revisionSource: revisionCandidates.length ? "text" : "",
            titleSource: title ? "text" : ""
        };
    }

    async function renderTitleBlock(page) {
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(2, 2200 / Math.max(baseViewport.width, baseViewport.height));
        const viewport = page.getViewport({ scale: Math.max(scale, 0.5) });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;

        const crop = document.createElement("canvas");
        crop.width = Math.max(1, Math.floor(canvas.width * 0.98));
        crop.height = Math.max(1, Math.floor(canvas.height * 0.45));
        const context = crop.getContext("2d");
        context.drawImage(
            canvas,
            Math.floor(canvas.width * 0.01),
            Math.floor(canvas.height * 0.55),
            crop.width,
            crop.height,
            0,
            0,
            crop.width,
            crop.height
        );
        canvas.width = 0;
        canvas.height = 0;
        return crop;
    }

    async function extractPdf(file, worker) {
        const bytes = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: bytes }).promise;
        try {
            const page = await pdf.getPage(1);
            const textContent = await page.getTextContent();
            let extracted = extractFromPdfItems(getPdfItems(textContent), file);
            let ocrError = "";

            if (worker && (!extracted.drawingNumber || !extracted.revision || !extracted.title)) {
                try {
                    const crop = await renderTitleBlock(page);
                    const recognition = await worker.recognize(crop);
                    const ocrLines = (recognition.data.text || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
                    const ocrResult = extractFromLines(ocrLines, file, "ocr");
                    extracted = {
                        drawingNumber: extracted.numberSource === "text" ? extracted.drawingNumber : ocrResult.drawingNumber || extracted.drawingNumber,
                        revision: extracted.revisionSource === "text" ? extracted.revision : ocrResult.revision,
                        title: extracted.titleSource === "text" ? extracted.title : ocrResult.title,
                        numberSource: extracted.numberSource === "text" ? "text" : ocrResult.numberSource || extracted.numberSource,
                        revisionSource: extracted.revisionSource === "text" ? "text" : ocrResult.revision ? "ocr" : "",
                        titleSource: extracted.titleSource === "text" ? "text" : ocrResult.title ? "ocr" : ""
                    };
                    crop.width = 0;
                    crop.height = 0;
                } catch (error) {
                    ocrError = `OCR could not read this file: ${error.message || "unknown error"}`;
                }
            }

            const weights = [
                ["numberSource", 0.45],
                ["revisionSource", 0.25],
                ["titleSource", 0.30]
            ];
            let score = 0;
            for (const [sourceKey, weight] of weights) {
                if (extracted[sourceKey] === "text") score += weight * 0.95;
                else if (extracted[sourceKey] === "ocr") score += weight * 0.72;
                else if (extracted[sourceKey] === "filename") score += weight * 0.35;
            }
            return { ...extracted, confidence: score, ocrError };
        } finally {
            await pdf.destroy();
        }
    }

    async function processFiles() {
        if (isProcessing || !records.length) return;
        if (!window.pdfjsLib) {
            setStatus("PDF.js could not be loaded. Check your internet connection and reload the page.", "error");
            return;
        }

        setBusy(true);
        let worker = null;
        let ocrUnavailable = false;
        let ocrWarnings = 0;

        try {
            if (window.Tesseract) {
                try {
                    worker = await window.Tesseract.createWorker("eng", 1, {
                        logger: (message) => {
                            if (message.status === "recognizing text" && message.progress) {
                                setStatus(`Reading title block with OCR (${Math.round(message.progress * 100)}%).`, "working");
                            }
                        }
                    });
                } catch (error) {
                    ocrUnavailable = true;
                    console.error("Could not initialize OCR:", error);
                }
            } else {
                ocrUnavailable = true;
            }

            for (let index = 0; index < records.length; index += 1) {
                const record = records[index];
                record.error = "";
                setStatus(`Reading ${index + 1} of ${records.length}: ${record.file.name}`, "working");
                try {
                    const details = await extractPdf(record.file, worker);
                    record.drawingNumber = details.drawingNumber;
                    record.revision = details.revision;
                    record.title = details.title;
                    record.confidence = details.confidence;
                    record.processed = true;
                    record.filename = suggestedFilename(record.drawingNumber, record.revision, record.title);
                    record.filenameTouched = false;
                    if (details.ocrError) ocrWarnings += 1;
                } catch (error) {
                    record.processed = true;
                    record.confidence = null;
                    record.error = `Could not read: ${error.message || "invalid or damaged PDF"}`;
                }
                renderRows();
            }
        } finally {
            if (worker) {
                try {
                    await worker.terminate();
                } catch (error) {
                    console.error("Could not stop OCR worker:", error);
                }
            }
            setBusy(false);
        }

        const unreadable = records.filter((record) => record.error).length;
        const incomplete = records.filter((record) => record.processed && !record.error && record.confidence < 0.6).length;
        let message = `${records.length - unreadable} of ${records.length} PDF${records.length === 1 ? "" : "s"} read.`;
        if (incomplete) message += ` Review ${incomplete} low-confidence result${incomplete === 1 ? "" : "s"}.`;
        if (ocrUnavailable) message += " OCR is unavailable; only embedded PDF text was checked.";
        if (unreadable) message += ` ${unreadable} file${unreadable === 1 ? "" : "s"} could not be read.`;
        if (ocrWarnings) message += ` OCR failed on ${ocrWarnings} file${ocrWarnings === 1 ? "" : "s"}; embedded text was used where available.`;
        setStatus(message, unreadable || ocrUnavailable ? "error" : "");
    }

    async function downloadZip() {
        const ready = records.filter((record) => record.processed && !record.error);
        if (!ready.length || !window.JSZip) {
            setStatus(window.JSZip ? "Read at least one PDF before downloading." : "ZIP support could not be loaded. Check your internet connection and reload.", "error");
            return;
        }

        downloadButton.disabled = true;
        setStatus("Preparing your ZIP file…", "working");
        try {
            const zip = new window.JSZip();
            const usedNames = new Set();
            const outputNames = [];
            for (const record of ready) {
                const requestedName = filenameForZip(record.filename);
                const dot = requestedName.toLowerCase().lastIndexOf(".pdf");
                const stem = requestedName.slice(0, dot);
                let filename = requestedName;
                let suffix = 2;
                while (usedNames.has(filename.toLowerCase())) {
                    filename = `${stem} (${suffix++}).pdf`;
                }
                usedNames.add(filename.toLowerCase());
                outputNames.push({ record, filename });
                zip.file(filename, await record.file.arrayBuffer());
            }

            const blob = await zip.generateAsync({ type: "blob" });
            for (const { record, filename } of outputNames) {
                record.filename = filename;
                record.filenameTouched = true;
            }
            renderRows();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "renamed-drawings.zip";
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            setStatus(`${ready.length} PDF${ready.length === 1 ? "" : "s"} added to renamed-drawings.zip.`);
        } catch (error) {
            console.error("Could not create ZIP:", error);
            setStatus(`Could not create the ZIP file: ${error.message || "unknown error"}`, "error");
        } finally {
            setBusy(false);
        }
    }

    fileInput.addEventListener("change", (event) => addFiles(event.target.files));
    document.querySelector(".browse-link").addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            fileInput.click();
        }
    });
    dropZone.addEventListener("dragover", (event) => {
        event.preventDefault();
        if (!isProcessing) dropZone.classList.add("is-dragging");
    });
    dropZone.addEventListener("dragleave", (event) => {
        if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove("is-dragging");
    });
    dropZone.addEventListener("drop", (event) => {
        event.preventDefault();
        dropZone.classList.remove("is-dragging");
        addFiles(event.dataTransfer.files);
    });
    processButton.addEventListener("click", processFiles);
    downloadButton.addEventListener("click", downloadZip);

    formatSelect.addEventListener("change", () => {
        for (const record of records) {
            if (!record.filenameTouched) {
                record.filename = suggestedFilename(record.drawingNumber, record.revision, record.title);
            }
        }
        renderRows();
    });

    results.addEventListener("input", (event) => {
        const input = event.target.closest("input[data-field]");
        if (!input) return;
        const row = input.closest("tr[data-id]");
        const record = row && recordForId(row.dataset.id);
        if (!record) return;

        const field = input.dataset.field;
        record[field] = input.value;
        if (field === "filename") {
            record.filenameTouched = true;
        } else if (!record.filenameTouched) {
            record.filename = suggestedFilename(record.drawingNumber, record.revision, record.title);
            row.querySelector('[data-field="filename"]').value = record.filename;
        }
    });

    results.addEventListener("click", (event) => {
        const button = event.target.closest('button[data-action="remove"]');
        if (!button) return;
        const row = button.closest("tr[data-id]");
        const index = records.findIndex((record) => record.id === Number(row.dataset.id));
        if (index >= 0) records.splice(index, 1);
        renderRows();
        setBusy(false);
        setStatus(records.length ? `${records.length} PDF${records.length === 1 ? "" : "s"} in the list.` : "Add PDF files to get started.");
    });

    setBusy(false);
})();
