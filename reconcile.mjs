import { XMLParser, XMLValidator } from 'fast-xml-parser';

const items = value => Array.isArray(value) ? value : value == null ? [] : [value];
const parser = new XMLParser({
  ignoreAttributes: false, parseAttributeValue: false, processEntities: false,
});

export function reconcile(input) {
  const { junit_xml, junit_reports, observed, skipped_status = 4 } = input ?? {};
  const reports = junit_reports ?? [junit_xml];
  if ((junit_xml !== undefined && junit_reports !== undefined) ||
      !Array.isArray(reports) || reports.length < 1 || reports.length > 32 ||
      reports.some(xml => typeof xml !== 'string') ||
      reports.reduce((length, xml) => length + xml.length, 0) > 200_000 ||
      !Array.isArray(observed) || observed.length > 1000 ||
      !Number.isSafeInteger(skipped_status) || skipped_status < 1) {
    throw new Error('Provide junit_xml or 1–32 junit_reports, at most 200,000 XML characters total, and up to 1,000 observed rows.');
  }
  const suites = reports.flatMap((xml, index) => {
    if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml) || XMLValidator.validate(xml) !== true) {
      throw new Error(`Report ${index + 1} must be well-formed XML without a DTD or entity declarations.`);
    }
    const parsed = parser.parse(xml);
    if (!('testsuite' in parsed) && !('testsuites' in parsed)) {
      throw new Error(`Report ${index + 1} must have a testsuite or testsuites root.`);
    }
    return [...items(parsed.testsuite), ...items(parsed.testsuites?.testsuite)];
  });
  const counts = new Map();
  let source_cases = 0;
  let unmapped_cases = 0;
  function add(case_id, status_id, delta) {
    const key = `${case_id}:${status_id}`;
    const row = counts.get(key) ?? { case_id, status_id, expected: 0, observed: 0 };
    row[delta]++;
    counts.set(key, row);
  }
  while (suites.length) {
    const suite = suites.pop();
    suites.push(...items(suite?.testsuite));
    for (const test of items(suite?.testcase)) {
      if (++source_cases > 500) throw new Error('The source may contain up to 500 test cases.');
      const mappings = items(test?.properties?.property).filter(property => property?.['@_name'] === 'test_id');
      if (!mappings.length) {
        unmapped_cases++;
        continue;
      }
      const ids = [];
      for (const property of mappings) {
        for (const raw of String(property['@_value'] ?? property['#text'] ?? '').split(',')) {
          const match = /^C?([1-9]\d{0,14})$/.exec(raw.trim());
          if (!match) throw new Error('Each explicit test_id must be a positive case ID.');
          ids.push(Number(match[1]));
        }
      }
      if (ids.length > 20 || new Set(ids).size !== ids.length) {
        throw new Error('Each test case may map to up to 20 distinct case IDs.');
      }
      const status = test.failure !== undefined || test.error !== undefined ? 5 :
        test.skipped !== undefined ? skipped_status : 1;
      for (const id of ids) add(id, status, 'expected');
    }
  }
  for (const row of observed) {
    if (!Number.isSafeInteger(row?.case_id) || row.case_id < 1 ||
        !Number.isSafeInteger(row?.status_id) || row.status_id < 1) {
      throw new Error('Observed rows require positive numeric case_id and status_id values.');
    }
    add(row.case_id, row.status_id, 'observed');
  }
  const discrepancies = [...counts.values()].filter(row => row.expected !== row.observed)
    .sort((a, b) => a.case_id - b.case_id || a.status_id - b.status_id);
  return {
    matches: discrepancies.length === 0 && unmapped_cases === 0 && source_cases > 0,
    source_cases, unmapped_cases,
    expected_rows: [...counts.values()].reduce((total, row) => total + row.expected, 0),
    observed_rows: observed.length,
    discrepancies,
  };
}
