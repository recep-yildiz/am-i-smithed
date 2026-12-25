/** All interface text. Text about a campaign lives in its campaign file. */
export const LANGUAGES = ['en', 'tr'];

export function detectLanguage(env = process.env) {
  const locale = env.LC_ALL || env.LC_MESSAGES || env.LANG || Intl.DateTimeFormat().resolvedOptions().locale;
  return /^tr\b|^tr_/i.test(locale) ? 'tr' : 'en';
}

export const TEXT = {
  en: {
    tagline: 'Is my AI agent compromised?',
    verdict: {
      found: 'TRACES FOUND. This computer or a project on it matches a known attack.',
      suspicious: 'SUSPICIOUS. Something here resembles a known attack.',
      look: 'WORTH A LOOK. A weak trace was found, which may be harmless.',
      none: 'NO KNOWN TRACES FOUND. This does not prove you are safe.',
    },
    strength: { strong: 'strong', medium: 'medium', weak: 'weak' },
    steps: 'What to do',
    source: 'source',
    line: 'line',
    clean: 'no known traces',
    inventory: 'What your agents use',
    kind: { skill: 'skill', agent: 'agent', command: 'command', plugin: 'plugin', mcp: 'MCP server', connector: 'claude.ai connector', hook: 'hook' },
    kinds: { skill: 'skills', agent: 'agents', command: 'commands', plugin: 'plugins', mcp: 'MCP servers', connector: 'claude.ai connectors', hook: 'hooks' },
    status: { found: 'matches a known malicious one', suspicious: 'resembles a known malicious one', look: 'weak match, take a look', none: 'no known record', unchecked: 'not checked, only the name or address is visible from here' },
    nothingUsed: 'No skills, agents, commands, plugins, MCP servers or hooks were found.',
    others: (n) => `and ${n} more`,
    usedBy: 'used by',
    coverage: 'What was checked',
    counts: (c) => [
      `skill folders: ${c.skillFolders.length}`, `command history files: ${c.historyFiles}`,
      `project folders: ${c.repos} (${c.folders.join(', ')})`, `files read: ${c.filesRead}`,
    ],
    skipped: (n) => `could not be read, so not checked: ${n}`,
    more: (n) => `and ${n} more (use --json to see all)`,
    limits: 'What this cannot tell you',
    generalLimits: ['Only the attacks listed above are known to this tool. New ones will be missed.',
      'Skills your agent installed by itself may not appear in command history.',
      'Plugins that are built into an agent program are not listed, because they are part of the program and not separate files.',
      'Connectors added in claude.ai or ChatGPT run on other computers. Only the ones Claude Code has used can be named here.'],
    help: `Usage: am-i-smithed [folder ...] [options]

Checks the skills, agents, MCP servers, hooks and plugins your AI agents use
against known malicious ones, and looks for traces of known attacks. It only
reads files: nothing is changed, run or sent anywhere.

  folder            projects to check as well (default: the current folder)

Options:
  --lang en|tr      output language
  --json            machine-readable output
  --red-pill        list every add-on by name, and every limit
  --list            list the known attacks
  --no-color        plain text
  -v, --version     show the version
  -h, --help        show this help

Exit codes: 0 nothing or only weak traces, 1 traces found, 2 the check failed`,
    unknown: (arg) => `Unknown option: ${arg}`,
    badLang: 'Choose --lang en or --lang tr',
    notFolder: (dir) => `Not a folder: ${dir}`,
  },
  tr: {
    tagline: 'Yapay zekâ ajanım ele geçirildi mi?',
    verdict: {
      found: 'İZ BULUNDU. Bu bilgisayar ya da içindeki bir proje bilinen bir saldırıyla eşleşiyor.',
      suspicious: 'ŞÜPHELİ. Buradaki bir şey bilinen bir saldırıya benziyor.',
      look: 'BAKMAYA DEĞER. Zayıf bir iz bulundu, zararsız olabilir.',
      none: 'BİLİNEN BİR İZ BULUNAMADI. Bu, güvende olduğunu kanıtlamaz.',
    },
    strength: { strong: 'güçlü', medium: 'orta', weak: 'zayıf' },
    steps: 'Ne yapmalısın',
    source: 'kaynak',
    line: 'satır',
    clean: 'bilinen iz yok',
    inventory: 'Ajanlarının kullandıkları',
    kind: { skill: 'skill', agent: 'ajan', command: 'komut', plugin: 'eklenti', mcp: 'MCP sunucusu', connector: 'claude.ai bağlayıcısı', hook: 'hook' },
    kinds: { skill: 'skill', agent: 'ajan', command: 'komut', plugin: 'eklenti', mcp: 'MCP sunucusu', connector: 'claude.ai bağlayıcısı', hook: 'hook' },
    status: { found: 'bilinen bir zararlıyla eşleşiyor', suspicious: 'bilinen bir zararlıya benziyor', look: 'zayıf eşleşme, bir bak', none: 'bilinen kayıt yok', unchecked: 'kontrol edilemedi, buradan yalnızca adı ya da adresi görünüyor' },
    nothingUsed: 'Skill, ajan, komut, eklenti, MCP sunucusu ya da hook bulunamadı.',
    others: (n) => `ve ${n} tane daha`,
    usedBy: 'kullanan',
    coverage: 'Nelere bakıldı',
    counts: (c) => [
      `skill klasörü: ${c.skillFolders.length}`, `komut geçmişi dosyası: ${c.historyFiles}`,
      `proje klasörü: ${c.repos} (${c.folders.join(', ')})`, `okunan dosya: ${c.filesRead}`,
    ],
    skipped: (n) => `okunamadığı için kontrol edilemeyen: ${n}`,
    more: (n) => `ve ${n} tane daha (tümü için --json)`,
    limits: 'Bu araç neyi bilemez',
    generalLimits: ['Araç yalnızca yukarıdaki saldırıları tanır. Yenilerini kaçırır.',
      'Ajanının kendi kendine kurduğu skill\'ler komut geçmişinde görünmeyebilir.',
      'Ajan programının kendi içinde gelen eklentiler listelenmez. Ayrı dosyalar değil, programın parçasıdırlar.',
      'claude.ai ya da ChatGPT hesabına eklenen bağlayıcılar başka bilgisayarlarda çalışır. Burada yalnızca Claude Code\'un kullandıklarının adı görünebilir.'],
    help: `Kullanım: am-i-smithed [klasör ...] [seçenekler]

Yapay zekâ ajanlarının kullandığı skill, ajan, MCP sunucusu, hook ve eklentileri
bilinen zararlılarla karşılaştırır, bilinen saldırıların izlerini arar. Yalnızca
dosya okur: hiçbir şeyi değiştirmez, çalıştırmaz ve hiçbir yere göndermez.

  klasör            ayrıca bakılacak projeler (varsayılan: bulunduğun klasör)

Seçenekler:
  --lang en|tr      çıktı dili
  --json            programların okuyabileceği çıktı
  --red-pill        her eklentiyi adıyla, her sınırı da göster
  --list            bilinen saldırıları listele
  --no-color        renksiz çıktı
  -v, --version     sürümü göster
  -h, --help        bu yardımı göster

Çıkış kodları: 0 iz yok ya da yalnızca zayıf iz, 1 iz bulundu, 2 kontrol yapılamadı`,
    unknown: (arg) => `Bilinmeyen seçenek: ${arg}`,
    badLang: '--lang en ya da --lang tr seç',
    notFolder: (dir) => `Klasör değil: ${dir}`,
  },
};
