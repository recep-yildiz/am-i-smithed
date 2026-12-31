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
    kind: { skill: 'skill', task: 'scheduled task', agent: 'agent', command: 'command', plugin: 'plugin', mcp: 'MCP server', connector: 'claude.ai connector', hook: 'hook' },
    kinds: { skill: 'skills', task: 'scheduled tasks', agent: 'agents', command: 'commands', plugin: 'plugins', mcp: 'MCP servers', connector: 'claude.ai connectors', hook: 'hooks' },
    status: { found: 'matches a known malicious one', suspicious: 'resembles a known malicious one', look: 'weak match, take a look', none: 'no known record', unchecked: 'not checked' },
    gaps: {
      remote: 'it runs on another computer, only its name or address is here',
      container: 'what is inside the container image',
      download: 'what the command downloads while it runs',
      program: 'a program that is not a readable script',
      inline: 'code written inside the command, apart from known addresses',
      archive: 'the files inside an archive',
      missing: 'a script that was not found',
      large: 'the text of files over 1 MB, which were compared as exact copies only',
    },
    comparedFiles: (n) => `files compared: ${n}`,
    comparedPackages: (names) => `packages compared: ${names.length > 0 ? names.join(', ') : 'it names none'}`,
    notChecked: 'not checked',
    partly: (n) => `${n} of them could be checked only in part. See what is missing with --details`,
    installedFrom: 'installed from',
    projects: (n, agents) => `projects your agents remember: ${n}${n > 0 ? ` (${agents.join(', ')})` : ''}`,
    projectsMissing: (n) => `projects they remember that are not on this computer now: ${n}`,
    projectsLeftOut: 'projects your agents remember: left out (--here)',
    listDate: (list) => `malicious package list: ${list.updated} (${list.npm.toLocaleString('en')} npm, ${list.pypi.toLocaleString('en')} PyPI)`,
    listOld: (days) => `The list is ${days} days old. Newer packages will be missed. Run npx am-i-smithed@latest`,
    nothingUsed: 'No skills, agents, commands, plugins, MCP servers or hooks were found.',
    others: (n) => `and ${n} more`,
    usedBy: 'used by',
    coverage: 'What was checked',
    counts: (c) => [
      `agent folders: ${c.agentFolders.join(', ') || 0}`,
      `skill folders: ${c.skillFolders.length}`, `command history files: ${c.historyFiles}`,
      `project folders: ${c.repos} (${c.folders.join(', ')})`, `files read: ${c.filesRead}`,
    ],
    skipped: (n) => `could not be read, so not checked: ${n}`,
    more: (n) => `and ${n} more (use --json to see all)`,
    since: (date) => `Since the last report (${date})`,
    change: { added: 'new', changed: 'its files or packages have changed', removed: 'gone' },
    nothingNew: 'nothing new',
    knownBefore: (n) => `Matches from before that are still there: ${n}. Run it without --since to see them.`,
    sinceLimits: 'Not noticed: an MCP server or hook of which only the address or an option changed.',
    limits: 'What this cannot tell you',
    generalLimits: ['Only the attacks listed above are known to this tool. New ones will be missed.',
      'Skills your agent installed by itself may not appear in command history.',
      'Plugins that are built into an agent program are not listed, because they are part of the program and not separate files.',
      'Connectors added in claude.ai or ChatGPT run on other computers. Only the ones Claude Code has used can be named here.'],
    help: `Usage: am-i-smithed [folder ...] [options]

Checks the skills, agents, MCP servers, hooks and plugins your AI agents use
against known malicious ones, and looks for traces of known attacks. It only
reads files: nothing is changed, run or sent anywhere.

  folder            other projects to check (default: the current folder)
                    Projects your agents remember are always included.

Options:
  --lang en|tr      output language
  --json            machine-readable output
  --red-pill        technical report: what was compared for each add-on and
                    what was not (also: --details)
  --here            leave out the projects your agents remember
  --package-list <file>
                    use a newer malicious package list than the bundled one
  --since <report>  show only what is new since an earlier --json report
  --list            list the known attacks
  --no-color        plain text
  -v, --version     show the version
  -h, --help        show this help

Exit codes: 0 nothing or only weak traces, 1 traces found, 2 the check failed`,
    unknown: (arg) => `Unknown option: ${arg}`,
    badLang: 'Choose --lang en or --lang tr',
    noList: 'Name the file after --package-list',
    noReport: 'Name the earlier report after --since',
    badReport: (file) => `Not a report that --json of this version prints: ${file}`,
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
    kind: { skill: 'skill', task: 'zamanlanmış görev', agent: 'ajan', command: 'komut', plugin: 'eklenti', mcp: 'MCP sunucusu', connector: 'claude.ai bağlayıcısı', hook: 'hook' },
    kinds: { skill: 'skill', task: 'zamanlanmış görev', agent: 'ajan', command: 'komut', plugin: 'eklenti', mcp: 'MCP sunucusu', connector: 'claude.ai bağlayıcısı', hook: 'hook' },
    status: { found: 'bilinen bir zararlıyla eşleşiyor', suspicious: 'bilinen bir zararlıya benziyor', look: 'zayıf eşleşme, bir bak', none: 'bilinen kayıt yok', unchecked: 'kontrol edilemedi' },
    gaps: {
      remote: 'başka bir bilgisayarda çalışıyor, burada yalnızca adı ya da adresi var',
      container: 'konteyner imajının içi',
      download: 'komutun çalışırken indirdiği şey',
      program: 'okunabilir bir betik olmayan program',
      inline: 'komutun içine yazılmış kod (bilinen adresler dışında)',
      archive: 'bir arşivin içindeki dosyalar',
      missing: 'bulunamayan bir betik',
      large: '1 MB üzerindeki dosyaların metni (yalnızca birebir kopya olarak karşılaştırıldı)',
    },
    comparedFiles: (n) => `karşılaştırılan dosya: ${n}`,
    comparedPackages: (names) => `karşılaştırılan paket: ${names.length > 0 ? names.join(', ') : 'paket adı geçmiyor'}`,
    notChecked: 'kontrol edilemeyen',
    partly: (n) => `Bunların ${n} tanesi yalnızca kısmen kontrol edilebildi. Eksik kısımlar için: --details`,
    installedFrom: 'kurulduğu yer',
    projects: (n, agents) => `ajanlarının hatırladığı proje: ${n}${n > 0 ? ` (${agents.join(', ')})` : ''}`,
    projectsMissing: (n) => `hatırladıkları ama şu an bu bilgisayarda olmayan proje: ${n}`,
    projectsLeftOut: 'ajanlarının hatırladığı projeler: atlandı (--here)',
    listDate: (list) => `zararlı paket listesi: ${list.updated} (${list.npm.toLocaleString('tr')} npm, ${list.pypi.toLocaleString('tr')} PyPI)`,
    listOld: (days) => `Liste ${days} gün önce hazırlanmış. Daha yeni paketleri kaçırır. Şunu çalıştır: npx am-i-smithed@latest`,
    nothingUsed: 'Skill, ajan, komut, eklenti, MCP sunucusu ya da hook bulunamadı.',
    others: (n) => `ve ${n} tane daha`,
    usedBy: 'kullanan',
    coverage: 'Nelere bakıldı',
    counts: (c) => [
      `ajan klasörü: ${c.agentFolders.join(', ') || 0}`,
      `skill klasörü: ${c.skillFolders.length}`, `komut geçmişi dosyası: ${c.historyFiles}`,
      `proje klasörü: ${c.repos} (${c.folders.join(', ')})`, `okunan dosya: ${c.filesRead}`,
    ],
    skipped: (n) => `okunamadığı için kontrol edilemeyen: ${n}`,
    more: (n) => `ve ${n} tane daha (tümü için --json)`,
    since: (date) => `Son rapordan bu yana (${date})`,
    change: { added: 'yeni', changed: 'dosyaları ya da paketleri değişmiş', removed: 'artık yok' },
    nothingNew: 'yeni bir şey yok',
    knownBefore: (n) => `Önceden bulunan ve hâlâ duran eşleşme: ${n}. Görmek için --since olmadan çalıştır.`,
    sinceLimits: 'Fark edilmeyen: yalnızca adresi ya da bir seçeneği değişen MCP sunucusu veya hook.',
    limits: 'Bu araç neyi bilemez',
    generalLimits: ['Araç yalnızca yukarıdaki saldırıları tanır. Yenilerini kaçırır.',
      'Ajanının kendi kendine kurduğu skill\'ler komut geçmişinde görünmeyebilir.',
      'Ajan programının kendi içinde gelen eklentiler listelenmez. Ayrı dosyalar değil, programın parçasıdırlar.',
      'claude.ai ya da ChatGPT hesabına eklenen bağlayıcılar başka bilgisayarlarda çalışır. Burada yalnızca Claude Code\'un kullandıklarının adı görünebilir.'],
    help: `Kullanım: am-i-smithed [klasör ...] [seçenekler]

Yapay zekâ ajanlarının kullandığı skill, ajan, MCP sunucusu, hook ve eklentileri
bilinen zararlılarla karşılaştırır, bilinen saldırıların izlerini arar. Yalnızca
dosya okur: hiçbir şeyi değiştirmez, çalıştırmaz ve hiçbir yere göndermez.

  klasör            bakılacak başka projeler (varsayılan: bulunduğun klasör)
                    Ajanlarının hatırladığı projelere her zaman bakılır.

Seçenekler:
  --lang en|tr      çıktı dili
  --json            programların okuyabileceği çıktı
  --red-pill        teknik rapor: her öğe için neyin karşılaştırıldığı ve
                    neyin kontrol edilemediği (ya da: --details)
  --here            ajanlarının hatırladığı projeleri atla
  --package-list <dosya>
                    araçla gelenden daha yeni bir zararlı paket listesi kullan
  --since <rapor>   yalnızca eski bir --json raporundan bu yana yeni olanı göster
  --list            bilinen saldırıları listele
  --no-color        renksiz çıktı
  -v, --version     sürümü göster
  -h, --help        bu yardımı göster

Çıkış kodları: 0 iz yok ya da yalnızca zayıf iz, 1 iz bulundu, 2 kontrol yapılamadı`,
    unknown: (arg) => `Bilinmeyen seçenek: ${arg}`,
    badLang: '--lang en ya da --lang tr seç',
    noList: '--package-list seçeneğinden sonra dosyayı yaz',
    noReport: '--since seçeneğinden sonra eski raporu yaz',
    badReport: (file) => `Bu sürümün --json çıktısı değil: ${file}`,
    notFolder: (dir) => `Klasör değil: ${dir}`,
  },
};
