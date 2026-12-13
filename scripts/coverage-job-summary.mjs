import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function summaryMarkdown(title, report) {
  const rows = metricRows(report);
  const lines = [
    `### ${title} coverage`,
    '',
    '| Metric | Result |',
    '| --- | --- |',
    ...rows.map(([metric, result]) => `| ${metric} | ${result} |`),
    '',
  ];

  return lines.join('\n');
}

function metricRows(report) {
  const istanbul = report.total;
  if (istanbul?.lines && istanbul.statements && istanbul.branches && istanbul.functions) {
    return [
      ['Lines', formatIstanbul(report.total.lines)],
      ['Statements', formatIstanbul(report.total.statements)],
      ['Branches', formatIstanbul(report.total.branches)],
      ['Functions', formatIstanbul(report.total.functions)],
    ];
  }

  const totals = report.totals;
  if (
    !totals ||
    typeof totals.covered_lines !== 'number' ||
    typeof totals.num_statements !== 'number'
  ) {
    throw new Error('Unrecognized coverage summary');
  }

  const rows = [
    [
      'Lines',
      formatCount(
        totals.percent_statements_covered_display,
        totals.covered_lines,
        totals.num_statements,
      ),
    ],
  ];

  if (
    typeof totals.covered_branches === 'number' &&
    typeof totals.num_branches === 'number'
  ) {
    rows.push([
      'Branches',
      formatCount(
        totals.percent_branches_covered_display,
        totals.covered_branches,
        totals.num_branches,
      ),
    ]);
    rows.push([
      'Combined',
      formatCount(
        totals.percent_covered_display,
        totals.covered_lines + totals.covered_branches,
        totals.num_statements + totals.num_branches,
      ),
    ]);
  }

  return rows;
}

function formatIstanbul(metric) {
  return formatCount(metric.pct, metric.covered, metric.total);
}

function formatCount(display, covered, total) {
  const missing = display === 'Unknown' || display === undefined || display === null;
  const pct = missing ? 'n/a' : `${display}%`;

  return `${pct} (${covered}/${total})`;
}

function main() {
  const [title, file] = process.argv.slice(2);
  if (!title || !file) {
    console.error(
      'usage: node scripts/coverage-job-summary.mjs <title> <summary.json>',
    );
    process.exit(1);
  }

  const report = JSON.parse(readFileSync(file, 'utf8'));
  process.stdout.write(summaryMarkdown(title, report));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
