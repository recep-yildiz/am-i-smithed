/**
 * Opens the public report behind each trace, and says whether the trace is named there.
 *
 *   node scripts/check-sources.js [campaign id ...]
 *
 * Fails when a report does not exist. Some sites refuse programs or build their pages in
 * the browser, so anything else is a note for the person who reviews the change.
 */
import { pathToFileURL } from 'node:url';
import { readCampaigns } from '../src/campaigns.js';

const GONE = new Set([404, 410]);

/** The words of a check that a report should contain. Long lists are checked by a few examples. */
export function tracesOf(check) {
  const all = [...(check.sources ?? []), ...(check.sha256 ?? []), ...Object.values(check.blobs ?? {}), ...(check.contains_all ?? [])];
  return all.length > 5 ? [all[0], all[Math.floor(all.length / 2)], all[all.length - 1]] : all;
}

/** Reports often write addresses as "example[.]com", so that nobody opens them by accident. */
export const plainText = (page) => page.replace(/<[^>]*>/g, '').replace(/\[(\.|:|:\/\/)\]/g, '$1').replace(/hxxp/gi, 'http').toLowerCase();

/** Long lists are often in a file next to the report. */
function attachments(page, address) {
  const links = [...page.matchAll(/href="([^"]+\.(?:csv|txt|json))"/g)].map(([, link]) => new URL(link, address));
  return links.filter(({ host }) => host === new URL(address).host).slice(0, 5);
}

/** @returns {Promise<{ ok: boolean, text?: string, note?: string }>} */
export async function readReport(address, open = fetch) {
  try {
    const response = await open(address, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; source check)' } });
    if (GONE.has(response.status)) return { ok: false, note: `does not exist (${response.status})` };
    if (!response.ok) return { ok: true, note: `could not be read (${response.status})` };
    const page = await response.text();
    const files = await Promise.all(attachments(page, address).map(async (link) => (await open(link)).text()));
    return { ok: true, text: [page, ...files].map(plainText).join('\n') };
  } catch (error) {
    return { ok: error.cause?.code !== 'ENOTFOUND', note: `could not be opened (${error.cause?.code ?? error.message})` };
  }
}

async function checkCampaigns(ids) {
  const campaigns = readCampaigns().filter(({ id }) => ids.length === 0 || ids.includes(id));
  const reports = new Map();
  for (const { id, checks, references } of campaigns) {
    for (const address of new Set([...references, ...checks.map((check) => check.source)])) {
      if (!reports.has(address)) reports.set(address, await readReport(address));
      const { ok, note } = reports.get(address);
      if (note) console.log(`${ok ? 'look' : 'FAIL'}  ${id}: ${address} ${note}`);
      if (!ok) process.exitCode = 1;
    }
    for (const check of checks) {
      const { text } = reports.get(check.source);
      const absent = text ? tracesOf(check).filter((trace) => !text.includes(trace.toLowerCase())) : [];
      if (absent.length > 0) console.log(`look  ${id}, ${check.id}: not found in the report: ${absent.join(', ')}`);
    }
    console.log(`done  ${id}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await checkCampaigns(process.argv.slice(2));
