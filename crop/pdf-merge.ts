#!/usr/bin/env node
import { PDFDocument } from 'pdf-lib';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const HELP = `
pdf-merge - merge multiple PDF files into one

Usage:
  node pdf-merge.ts <input1.pdf> <input2.pdf> [...] <output.pdf>

Arguments:
  input.pdf   One or more source PDF files, in the order to merge.
  output.pdf  Output path. Must come last.

Example:
  node pdf-merge.ts a.pdf b.pdf c.pdf combined.pdf
`;

function fail(msg: string): never {
  console.error('Error: ' + msg);
  console.error(HELP);
  process.exit(1);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length < 3 || args[0] === '-h' || args[0] === '--help') {
    console.log(HELP);
    process.exit(args[0] === '-h' || args[0] === '--help' ? 0 : 1);
  }

  const inputs = args.slice(0, -1);
  const outputPath = args[args.length - 1];

  const out = await PDFDocument.create();
  let totalPages = 0;

  for (const input of inputs) {
    const srcBytes = await readFile(resolve(input));
    const src = await PDFDocument.load(srcBytes, { ignoreEncryption: true });
    const copied = await out.copyPages(src, src.getPageIndices());
    for (const page of copied) out.addPage(page);
    totalPages += copied.length;
    console.log(`Added ${copied.length} page(s) from ${input}`);
  }

  const outBytes = await out.save();
  await writeFile(resolve(outputPath), outBytes);
  console.log(`Wrote ${totalPages} page(s) -> ${outputPath}`);
}

main().catch((err: unknown) => {
  console.error('Error: ' + (err instanceof Error ? err.message : String(err)));
  process.exit(1);
});