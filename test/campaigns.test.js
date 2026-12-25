import assert from 'node:assert/strict';
import test from 'node:test';
import { readCampaigns } from '../src/campaigns.js';
import { CHECK_TYPES } from '../src/checks.js';
import { LANGUAGES } from '../src/text.js';

const translated = (value) => LANGUAGES.every((lang) => value[lang]?.length > 0);
const sameLength = (value) => value.en.length === value.tr.length;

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
