/**
 * Tiny client-side PDF for a 4in x 6in yardage card.
 * Uses the standard Helvetica fonts so the file stays small and offline.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.YardagePDF = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const PAGE_W = 288;
  const PAGE_H = 432;

  function pdfLiteral(value) {
    const input = String(value ?? "");
    let out = "";
    for (let i = 0; i < input.length; i += 1) {
      const code = input.charCodeAt(i);
      let byte = code;
      if (code === 0x00b0) byte = 0xb0;
      else if (code === 0x2022) byte = 0x95;
      else if (code === 0x2013 || code === 0x2014) byte = 0x2d;
      else if (code > 255) byte = 0x3f;
      if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
        out += `\\${String.fromCharCode(byte)}`;
      } else if (byte < 32 || byte > 126) {
        out += `\\${byte.toString(8).padStart(3, "0")}`;
      } else {
        out += String.fromCharCode(byte);
      }
    }
    return `(${out})`;
  }

  function clipText(value, fontSize, maxWidth) {
    const text = String(value ?? "").replace(/\s+/g, " ").trim();
    const maxChars = Math.max(1, Math.floor(maxWidth / (fontSize * 0.52)));
    if (text.length <= maxChars) return text;
    return `${text.slice(0, Math.max(1, maxChars - 1))}...`;
  }

  function textWidth(text, fontSize) {
    return String(text).length * fontSize * 0.52;
  }

  function buildYardagePdf(card) {
    const columns = Array.isArray(card.columns) && card.columns.length
      ? card.columns
      : [{ key: "club", label: "Club" }];
    const rows = Array.isArray(card.rows) ? card.rows : [];
    const margin = 10;
    const headerH = 40;
    const footerH = 18;
    const tableTop = PAGE_H - margin - headerH;
    const tableBottom = margin + footerH;
    const rowCount = Math.max(1, rows.length) + 1;
    const rowH = Math.max(11, Math.min(20, (tableTop - tableBottom) / rowCount));
    const tableW = PAGE_W - margin * 2;
    const weights = columns.map((col) => (col.key === "club" ? 1.35 : 1));
    const weightSum = weights.reduce((sum, value) => sum + value, 0);
    const colW = weights.map((weight) => (tableW * weight) / weightSum);

    const cmds = [];
    const fill = (r, g, b) => cmds.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    const stroke = (r, g, b) => cmds.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
    const rect = (x, y, w, h) => cmds.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re`);

    fill(1, 1, 1);
    rect(0, 0, PAGE_W, PAGE_H);
    cmds.push("f");

    fill(0.118, 0.231, 0.192);
    rect(margin, PAGE_H - margin - headerH, tableW, headerH);
    cmds.push("f");

    fill(1, 1, 1);
    drawText(cmds, "F2", 11, margin + 6, PAGE_H - margin - 16, card.title || "Yardage Card", "left", tableW - 12);
    drawText(cmds, "F1", 8, margin + 6, PAGE_H - margin - 28, card.profile || "", "left", tableW * 0.55);
    drawText(cmds, "F2", 8, margin + tableW * 0.5, PAGE_H - margin - 28, card.conditionsLine || "", "right", tableW * 0.5 - 6);

    let y = tableTop;
    columns.forEach((col, index) => {
      const x = margin + colW.slice(0, index).reduce((sum, value) => sum + value, 0);
      if (col.key === "full") {
        fill(0.925, 0.957, 0.941);
        rect(x, y - rowH, colW[index], rowH);
        cmds.push("f");
      }
    });
    fill(0.949, 0.973, 0.961);
    rect(margin, y - rowH, tableW, rowH);
    cmds.push("f");
    fill(0.118, 0.231, 0.192);
    let xCursor = margin;
    columns.forEach((col, index) => {
      drawText(cmds, "F2", 7.5, xCursor + 2, y - rowH + 4.5, col.label, "center", colW[index] - 4);
      xCursor += colW[index];
    });

    rows.forEach((row, rowIndex) => {
      y -= rowH;
      if (rowIndex % 2 === 1) {
        fill(0.973, 0.980, 0.988);
        rect(margin, y - rowH, tableW, rowH);
        cmds.push("f");
      }
      const fullIndex = columns.findIndex((col) => col.key === "full");
      if (fullIndex >= 0) {
        const fullX = margin + colW.slice(0, fullIndex).reduce((sum, value) => sum + value, 0);
        fill(rowIndex % 2 === 1 ? 0.902 : 0.949, rowIndex % 2 === 1 ? 0.949 : 0.973, rowIndex % 2 === 1 ? 0.925 : 0.961);
        rect(fullX, y - rowH, colW[fullIndex], rowH);
        cmds.push("f");
      }
      fill(0.059, 0.090, 0.165);
      xCursor = margin;
      columns.forEach((col, index) => {
        const font = col.key === "club" || col.key === "full" ? "F2" : "F1";
        drawText(cmds, font, 8, xCursor + 2, y - rowH + 3.8, row[col.key] || "", "center", colW[index] - 4);
        xCursor += colW[index];
      });
    });

    fill(0.35, 0.4, 0.45);
    drawText(cmds, "F1", 6, margin, margin + 4, card.modelNote || "", "left", tableW);

    stroke(0.118, 0.231, 0.192);
    cmds.push("1.4 w");
    rect(margin, margin, tableW, PAGE_H - margin * 2);
    cmds.push("S");

    const stream = `${cmds.join("\n")}\n`;
    const objects = [
      "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj",
      "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj",
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj`,
      `4 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj`,
      "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj",
      "6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj"
    ];
    return buildPdf(objects);
  }

  function drawText(cmds, font, size, x, y, value, align, maxWidth) {
    const shown = clipText(value, size, maxWidth);
    if (!shown) return;
    const width = textWidth(shown, size);
    let tx = x;
    if (align === "center") tx = x + Math.max(0, (maxWidth - width) / 2);
    if (align === "right") tx = x + Math.max(0, maxWidth - width);
    cmds.push(`BT /${font} ${size} Tf ${tx.toFixed(2)} ${y.toFixed(2)} Td ${pdfLiteral(shown)} Tj ET`);
  }

  function buildPdf(objects) {
    let out = "%PDF-1.4\n";
    const offsets = [0];
    objects.forEach((obj) => {
      offsets.push(out.length);
      out += `${obj}\n`;
    });
    const xrefAt = out.length;
    let xref = `xref\n0 ${objects.length + 1}\n`;
    xref += "0000000000 65535 f \n";
    for (let i = 1; i <= objects.length; i += 1) {
      xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    out += xref;
    out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
    return out;
  }

  return {
    PAGE_W,
    PAGE_H,
    buildYardagePdf,
    pdfLiteral
  };
});
