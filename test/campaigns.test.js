import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { readCampaigns } from '../src/campaigns.js';
import { CHECK_TYPES } from '../src/checks.js';
import { LANGUAGES } from '../src/text.js';

const translated = (value) => LANGUAGES.every((lang) => value[lang]?.length > 0);
const sameLength = (value) => value.en.length === value.tr.length;

/** Honest places that also host malicious things. The place alone must never be a trace. */
const SHARED_HOSTS = new Set([
  'github.com', 'raw.githubusercontent.com', 'gist.github.com', 'gitlab.com', 'npmjs.com', 'www.npmjs.com', 'registry.npmjs.org', 'pypi.org',
  'surge.sh', 'vercel.app', 'netlify.app', 'pages.dev', 'workers.dev', 'trycloudflare.com', 'loca.lt', 'lhr.life', 'app.lhr.life', 'free.pinggy.net',
  'rentry.co', 'pastebin.com', 'skills.sh', 'clawhub.ai', 'huggingface.co', 'discord.com', 'webhook.site', 'localhost', '127.0.0.1',
]);
const folder = new URL('../campaigns/', import.meta.url);

test('the campaigns folder holds only text about attacks, never samples', () => {
  for (const name of fs.readdirSync(folder)) {
    assert.match(name, /^[a-z0-9-]+\.(json|txt)$/);
    assert.ok(!fs.readFileSync(new URL(name, folder)).includes(0), name);
  }
});

for (const name of fs.readdirSync(folder).filter((file) => file.endsWith('.txt'))) {
  test(`${name}: every line is one complete address, owner/repo or skill name`, () => {
    const lines = fs.readFileSync(new URL(name, folder), 'utf8').trim().split(/\r?\n/);
    assert.equal(new Set(lines).size, lines.length, 'a line is there twice');
    for (const line of lines) {
      assert.match(line.toLowerCase(), /^([\w-]+(\.[\w-]+)+|[\w.-]+\/[\w.-]+|[a-z0-9]+(-[a-z0-9]+)+)$/, line);
      assert.ok(!SHARED_HOSTS.has(line.toLowerCase()), `${line} also hosts honest projects`);
    }
  });
}

for (const campaign of readCampaigns()) {
  test(`${campaign.id}: required fields and translations`, () => {
    assert.match(campaign.id, /^[a-z0-9-]+$/);
    assert.match(campaign.reported, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(campaign.references.every((url) => url.startsWith('https://')));
    assert.ok(translated(campaign.summary));
    assert.ok(!campaign.warning || translated(campaign.warning));
    assert.ok(translated(campaign.limits) && sameLength(campaign.limits));
  });

  test(`${campaign.id}: checks are valid`, () => {
    const ids = campaign.checks.map((check) => check.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const check of campaign.checks) {
      assert.ok(CHECK_TYPES[check.type], check.id);
      assert.ok(['strong', 'medium', 'weak'].includes(check.strength), check.id);
      assert.ok(check.os.length > 0 && check.os.every((name) => ['windows', 'macos', 'linux'].includes(name)), check.id);
      assert.ok(check.source.startsWith('https://') && translated(check.about), check.id);
      assert.ok(translated(campaign.steps[check.shows]) && sameLength(campaign.steps[check.shows]), check.id);
      for (const hash of check.sha256 ?? []) assert.match(hash, /^[0-9a-f]{64}$/);
      for (const id of Object.values(check.blobs ?? {})) assert.match(id, /^[0-9a-f]{40}$/);
    }
  });
}
