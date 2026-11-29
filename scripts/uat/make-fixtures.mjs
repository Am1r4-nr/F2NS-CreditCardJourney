// Makes made-up CCRIS-style PDFs for the upload test. The layout is a GUESS, not a real BNM report.
// Needs: npm install --no-save @cantoo/pdf-lib
import { PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { writeFileSync } from 'node:fs';

export const LINES = [
  'CCRIS Report (made-up test data)',
  'Summary',
  'Credit Card',
  'Lender: Test Bank Berhad',
  'Credit Limit RM 3,000.00',
  'Outstanding Balance RM 1,800.00',
  'Minimum Payment RM 90.00',
  '0 0 1 0 0 0 0 0 0 0 0 0',
  'Hire Purchase',
  'Lender: Test Auto Finance',
  'Approved Amount RM 45,000.00',
  'Outstanding Balance RM 31,200.00',
  'Instalment Amount RM 720.00',
  '0 0 0 0 0 0 0 0 0 0 0 0',
];

async function make(password) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  LINES.forEach((l, i) => page.drawText(l, { x: 50, y: 790 - i * 22, size: 11, font }));
  if (password) await doc.encrypt({ userPassword: password, ownerPassword: password + '-owner', permissions: {} });
  return doc.save();
}
writeFileSync('scripts/uat/fixtures/ccris-plain.pdf', await make());
writeFileSync('scripts/uat/fixtures/ccris-locked.pdf', await make('21Aug2026Nur'));
writeFileSync('scripts/uat/fixtures/not-a-pdf.pdf', 'this is just text');
console.log('fixtures written');
