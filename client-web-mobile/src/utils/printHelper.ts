declare global {
  interface Window {
    electronAPI?: {
      isElectron?: boolean;
      printHtml: (html: string, title?: string) => Promise<string>;
    };
  }
}

function collectStyles(): string {
  let css = '';
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        css += rule.cssText + '\n';
      }
    } catch {
      // Ignore cross-origin sheets
    }
  }
  return css;
}

export async function printElementById(elementId: string, title = 'AH-School-Print'): Promise<void> {
  const el = document.getElementById(elementId);
  if (!el) {
    window.print();
    return;
  }

  const styles = collectStyles();
  const baseHref = window.location.href.split('#')[0];

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <base href="${baseHref}" />
  <title>${title}</title>
  <style>
    ${styles}
    html, body {
      background: #ffffff !important;
      color: #0f172a !important;
      margin: 0 !important;
      padding: 12px !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .no-print { display: none !important; }
    .challan-sheet {
      display: grid !important;
      grid-template-columns: repeat(3, 1fr) !important;
      gap: 8px !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      page-break-after: always !important;
      break-after: page !important;
      margin-bottom: 12px !important;
    }
    .challan-sheet:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
    .ah-id-pair {
      display: grid !important;
      grid-template-columns: repeat(2, 260px) !important;
      gap: 16px !important;
      margin-bottom: 16px !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
  </style>
</head>
<body>
  ${el.outerHTML}
</body>
</html>`;

  if (window.electronAPI?.printHtml) {
    await window.electronAPI.printHtml(html, title);
    return;
  }

  const popup = window.open('', '_blank', 'width=960,height=720');
  if (popup) {
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    setTimeout(() => {
      popup.focus();
      popup.print();
    }, 350);
  } else {
    window.print();
  }
}
