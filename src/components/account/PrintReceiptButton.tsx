"use client";

export default function PrintReceiptButton() {
  return <button type="button" className="dc-button print:hidden" onClick={() => window.print()}>Print or save as PDF</button>;
}
