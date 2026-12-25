import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Prepares a parsed campaign for scanning. Long source lists live in a text file
 * next to the campaign, and readText returns such a file by name.
 */
export function withSources(campaign, readText) {
  const checks = campaign.checks.map((check) => (check.sources_file
    ? { ...check, sources: readText(check.sources_file).toLowerCase().split(/\r?\n/).filter(Boolean) }
    : check));
  return { ...campaign, checks };
}

/** Reads every campaign from the campaigns folder. */
export function readCampaigns() {
  const dir = fileURLToPath(new URL('../campaigns/', import.meta.url));
  const readText = (name) => fs.readFileSync(path.join(dir, name), 'utf8');
  return fs.readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => withSources(JSON.parse(readText(name)), readText));
}
