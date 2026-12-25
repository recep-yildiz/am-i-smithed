import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CAMPAIGN_DIR = fileURLToPath(new URL('../campaigns/', import.meta.url));

/** Loads every campaign file. Long source lists live in a text file next to it. */
export function loadCampaigns(dir = CAMPAIGN_DIR) {
  return fs.readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => {
      const campaign = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
      for (const check of campaign.checks) {
        if (!check.sources_file) continue;
        const listed = fs.readFileSync(path.join(dir, check.sources_file), 'utf8');
        check.sources = listed.toLowerCase().split(/\r?\n/).filter(Boolean);
      }
      return campaign;
    });
}
