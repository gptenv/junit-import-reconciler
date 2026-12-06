import { createProductWorker } from './product-worker.mjs';
import { reconcile } from './reconcile.mjs';

const path = '/v1/reconcile';
const description = 'Reconcile TestRail results against one JUnit report or a batch of CI shard reports. Requires explicit test_id case mappings and reports missing and extra results by case and status.';
const ciGuide = 'https://github.com/defcron/release-data-qa-mcp/blob/main/examples/testrail-ci/README.md';
const example = {
  junit_xml: '<testsuite><testcase name="smoke"><properties><property name="test_id" value="C101"/></properties></testcase></testsuite>',
  observed: [{ case_id: 101, status_id: 1 }],
};
const schema = {
  type: 'object', required: ['observed'], additionalProperties: false,
  oneOf: [{ required: ['junit_xml'] }, { required: ['junit_reports'] }],
  properties: {
    junit_xml: { type: 'string', maxLength: 200000 },
    junit_reports: { type: 'array', minItems: 1, maxItems: 32,
      items: { type: 'string', maxLength: 200000 } },
    observed: { type: 'array', maxItems: 1000, items: {
      type: 'object', required: ['case_id', 'status_id'], additionalProperties: false,
      properties: {
        case_id: { type: 'integer', minimum: 1 },
        status_id: { type: 'integer', minimum: 1 },
      },
    }},
    skipped_status: { type: 'integer', minimum: 1, default: 4 },
  },
};
const app = createProductWorker({
  operationId: 'reconcile_junit',
  name: 'JUnit Import Reconciler', path, description, price: '0.04', example, schema,
  guide: {
    href: `${ciGuide}#use-the-github-action`,
    label: 'Run the TestRail check in GitHub Actions',
  },
  review: { href: '/team-review', label: 'Book a C$1,000 TestRail CI pilot' },
  verificationReceipt: 'https://lumierepaycheck.org/v1/test-receipts?id=rcpt_ce0d74a0623e4512af95&url=https%3A%2F%2Fjunit-import-reconciler.defcronyke.workers.dev%2Fv1%2Freconcile',
  run: reconcile, privacy: 'Use redacted reports. The service makes no TestRail calls and records no submitted reports.',
});

app.get('/example/shards', c => {
  const request = {
    junit_reports: [example.junit_xml, example.junit_xml.replace('C101', 'C102')],
    observed: example.observed,
  };
  return c.json({ request, result: reconcile(request) });
});

const reviewSubject = encodeURIComponent('TestRail CI reconciliation pilot');
const reviewBrief = encodeURIComponent([
  'Target rollout date: ',
  'CI platform and TestRail importer: ',
  'Public project or workflow link (optional): ',
  'What would count as a passing rollout: ',
].join('\r\n'));

app.get('/team-review', c => c.html(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>TestRail CI Reconciliation Pilot</title>
<style>body { max-width: 46rem; margin: 3rem auto; padding: 0 1.25rem; font: 1rem/1.55 system-ui; }</style>
<main>
  <h1>TestRail CI Reconciliation Pilot</h1>
  <p><strong>C$1,000 fixed fee</strong> to verify one JUnit upload pipeline against one TestRail run.</p>
  <p>Parallel CI uploads can drop one result and repeat another while leaving the total unchanged. The pilot checks expected and observed counts by case and status within the agreed upload window.</p>
  <h2>What you receive</h2>
  <ul>
    <li>A reusable CI command or GitHub Actions step configured for your approved fixture and upload window.</li>
    <li>A short evidence report showing matching, missing, duplicate, and unmapped results.</li>
    <li>One retest with a corrected export or agreed replacement fixture.</li>
  </ul>
  <p><a href="${ciGuide}#try-the-synthetic-controls">Try the synthetic match and drift examples</a> · <a href="${ciGuide}#use-the-github-action">Preview the GitHub Actions step</a></p>
  <h2>Book the pilot</h2>
  <p>Email Jeremy with your rollout date, CI platform, and acceptance criteria. Share a public workflow link if available. Arrange a channel for private fixtures before sending them.</p>
  <p>Payment is due before work begins. The evidence report is delivered within two business days of receiving payment and the agreed files or test access.</p>
  <p><a href="mailto:jeremy@jeremycarter.ca?subject=${reviewSubject}&amp;body=${reviewBrief}">Email Jeremy to book the pilot</a></p>
  <h2>Order with USDC</h2>
  <p>The WURK checkout is 800 USDC including its platform fee. WURK holds the order funds and releases the seller payment after you approve the work. Use store chat before checkout if you need to confirm scope or input access.</p>
  <p><a href="https://wurk.fun/store/de168796-3c92-42f9-b41c-3b3a6e2b5c24">Order the pilot on WURK</a></p>
</main>
</html>`));

export default app;
