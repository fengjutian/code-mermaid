/**
 * omm scan [--model <name>] — CLI wrapper around lib/scan.ts.
 */

import { scanProject } from '../lib/scan.js';
import { readConfig } from './config.js';

export async function commandScan(args: string[]): Promise<void> {
  const cwd = process.cwd();

  // parse flags
  let modelOverride: string | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--model' && args[i + 1]) {
      modelOverride = args[++i];
    }
  }

  // resolve API key
  const config = readConfig(cwd);
  const apiKey =
    process.env.DEEPSEEK_API_KEY ||
    config.deepseek?.apiKey;

  if (!apiKey) {
    process.stderr.write(
      'DeepSeek API key not found.\n' +
      '  Set DEEPSEEK_API_KEY environment variable, or\n' +
      '  Run: omm config deepseek.apiKey <your-key>\n',
    );
    process.exit(1);
  }

  const result = await scanProject({
    cwd,
    apiKey,
    language: config.language,
    model: modelOverride ?? config.deepseek?.model,
    baseUrl: config.deepseek?.baseUrl,
    onProgress: (msg) => process.stderr.write(msg + '\n'),
  });

  process.stderr.write(
    `Done. Created ${result.plan.perspectives.length} perspective(s) with ${result.totalElements} element(s).\n` +
    `Run "omm view" to see the diagrams.\n`,
  );
}
