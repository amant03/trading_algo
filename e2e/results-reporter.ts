import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Reporter, TestCase, TestResult, FullConfig } from '@playwright/test/reporter';

/**
 * Minimal JSON reporter for the daily agent runner
 * (scripts/daily-agent/run.mjs). Writes every test's title path, status,
 * duration, errors and annotations to DAILY_RESULTS_JSON so the runner can
 * build the HTML/email report without scraping console output.
 */
interface SerializedTest {
  title: string;
  file: string;
  project: string;
  status: string;
  durationMs: number;
  errors: string[];
  annotations: { type: string; description: string }[];
  attachments: { name: string; path: string; contentType: string }[];
}

export default class DailyResultsReporter implements Reporter {
  // Keyed by full title: CI retries re-fire onTestEnd per attempt, and only
  // the final attempt's status/errors should reach the report.
  private byTitle = new Map<string, SerializedTest>();
  private startedAt = Date.now();

  onError(error: Error): void {
    // Never swallow load/startup errors: the runner's log file is the record.
    console.error(`[daily-agent] playwright error: ${error.message}`);
  }

  onStdErr(chunk: string | Buffer): void {
    console.error(String(chunk));
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    // Join ancestor suite titles with the leaf test title.
    const parts: string[] = [test.title];
    let suite = test.parent;
    while (suite && suite.title) {
      parts.unshift(suite.title);
      suite = suite.parent;
    }
    const serialized: SerializedTest = {
      title: parts.join(' > '),
      file: test.location.file,
      project: parts[0] ?? '',
      status: result.status,
      durationMs: result.duration,
      errors: (result.errors ?? []).map((e) =>
        // eslint-disable-next-line no-control-regex -- stripping ANSI colour from Playwright messages
        (e.message ?? String(e)).replace(/\u001b\[[0-9;]*m/g, '').slice(0, 1_500),
      ),
      annotations: (result.annotations ?? []).map((a) => ({
        type: a.type,
        description: a.description ?? '',
      })),
      attachments: (result.attachments ?? []).map((a) => ({
        name: a.name,
        path: a.path ?? '',
        contentType: a.contentType ?? '',
      })),
    };
    this.byTitle.set(serialized.title, serialized);
  }

  async onEnd(_config: FullConfig, _result: unknown): Promise<void> {
    const out =
      process.env.DAILY_RESULTS_JSON ?? 'test-results/daily-results.json';
    const tests = [...this.byTitle.values()];
    const payload = {
      generatedAt: new Date().toISOString(),
      durationMs: Date.now() - this.startedAt,
      stats: {
        total: tests.length,
        passed: tests.filter((t) => t.status === 'passed').length,
        failed: tests.filter((t) => t.status === 'failed' || t.status === 'timedOut').length,
        skipped: tests.filter((t) => t.status === 'skipped').length,
      },
      tests,
    };
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(payload, null, 2));
    console.log(
      `[daily-agent] playwright: ${payload.stats.passed} passed, ${payload.stats.failed} failed, ${payload.stats.skipped} skipped -> ${out}`,
    );
  }
}
