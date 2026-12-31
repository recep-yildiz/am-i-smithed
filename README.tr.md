<p align="center"><img src="assets/banner.svg" alt="am-i-smithed: Yapay zekâ ajanım ele geçirildi mi? Beş robot sırayla kontrol ediliyor, dördüncüsünün maskesi düşüyor ve çatlak robot maskesinin arkasında gözleri kırmızı yanan Knockoff çıkıyor." width="100%"></p>

<p align="center"><a href="README.md">English</a> · <b>Türkçe</b></p>

**Yapay zekâ ajanlarından biri başkası için mi çalışıyor?** am-i-smithed kullandığın skill, ajan, MCP sunucusu, hook ve eklentileri bilinen zararlılarla karşılaştırır, bilinen saldırıların bilgisayarda bıraktığı izleri arar. Yalnızca dosya okur, hesap istemez, hiçbir yere bir şey göndermez.

```sh
npx am-i-smithed
```

<p align="center"><img src="assets/demo-tr.svg" alt="Örnek çıktı: kullanılanlar arasında zararlı bir skill ve zararlı bir MCP sunucusu" width="100%"></p>

Banner'daki kırmızı gözlünün adı Knockoff. Biri kontrol edene kadar seninkilerden biri gibi görünür. Bu saldırılar da öyle: işe yarar görünen bir skill ya da indirdiğin projedeki bir ayar dosyası.

## Üç cevap

| Cevap | Anlamı |
|---|---|
| **eşleşme** | Bilinen bir zararlının aynısı ya da ona benziyor. Kaynağı ve doğru sırayla yapman gerekenleri görürsün. |
| **bilinen kayıt yok** | Karşılaştırıldı, hiçbir listede yok. Güvenli demek değildir. |
| **kontrol edilemedi** | Karşılaştıracak bir şey yoktu. Örneğin başka bir bilgisayardaki sunucu ya da bir konteyner imajı. |

Puan yok. `--details` teknik bir rapor verir: her öğe için neyin karşılaştırıldığı ve neyin karşılaştırılamadığı.

## Neler karşılaştırılıyor

| Öğe | Karşılaştırılan |
|---|---|
| Skill'ler, eklentiler, Claude Code'un zamanlanmış görevleri | Bütün dosyalar bilinen zararlı dosyalarla, bütün metin dosyaları bilinen adreslerle. Ayrıca talimatlarda, betiklerde ve bağımlılık dosyalarında adı geçen paketler (satırlara bölünmüş ya da Base64 ile gizlenmiş olsa da) |
| Hook'lar, MCP sunucuları | Başlattıkları paket, çalıştırdıkları yerel betik ve ikisinin içindeki adresler |
| Ajanlar, komutlar | Bilinen adresler ve ajana çalıştırmasını söyledikleri paketler |
| Projeler | `package.json`, `pyproject.toml`, npm, pnpm, Yarn, Bun, uv, Poetry ve Pipenv kilit dosyaları, `requirements.txt` ve yerleştirilmiş ayar dosyaları |
| Bu bilgisayar | npm, pnpm, uv ve pipx ile kurulan paketler, bilinen saldırıların bıraktığı dosyalar ve komut geçmişi |

Claude Code, Claude Desktop, Codex, Cursor, Gemini CLI, Kimi Code, OpenClaw, OpenCode, Qwen Code, VS Code ve Windsurf klasörlerine hem kullanıcı klasöründe hem de hatırladıkları bütün projelerde bakar. `CODEX_HOME` gibi ayarlarla taşınmış klasörleri de izler.

**Bu listede olmayan ajanlarda da çalışır.** İçinde skill ya da MCP sunucusu olan her gizli klasör ajan sayılır, yani yeni bir ajan ilk gününden kapsanır. Arkadaki model fark etmez: DeepSeek ile kullanılan Claude Code yine Claude Code'dur. Rapor, bakılan her ajan klasörünün adını yazar. Tanınmayan bir ajanın projelerine yalnızca klasörlerini sen verirsen bakılır.

Listeler yayımlanmış kaynaklardan geliyor:

- **Paketler:** [OSV](https://osv.dev) kayıtlarından yaklaşık 226.000 npm ve 12.000 PyPI paketi. Liste aracın içinde gelir, sonraki sürüm için her gün yenilenir, çıktıda tarihi yazar.
- **Saldırılar:** yapay zekâ ajanlarını hedef alan beş saldırı, herkese açık raporlarıyla:

| Saldırı | Burada tanınan |
|---|---|
| [LeaderboardCoup](https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/) | Rapordaki 33 sitenin ve 488 deponun tamamı. Bunlarda yaklaşık 10.000 sahte skill vardı |
| [ClawHavoc](https://unit42.paloaltonetworks.com/openclaw-ai-supply-chain-risk/) | 1.184 skill'in 324'ü adıyla, 1.141'ini yayımlayan dört hesap, saldırının adresleri ve dosyaları |
| [AI-Hulud](https://www.air.security/blog-posts/ai-hulud) ([ek kaynak](https://blog.gitguardian.com/ai-hulud-reused-github-accounts/)) | Projelere yerleştirilen ayarlar ve betikler, bilgisayarda kalan dosyalar |
| [testmetest](https://research.jfrog.com/post/beyond-testmetest-42-hijacked-github-repos/) | Bilgisayarda ve projelerde kalan dosyalar |
| [Cursor'daki sahte Claude Code eklentisi](https://www.stepsecurity.io/blog/claude-code-extension-trojanized) | Eklenti, bıraktığı dosyalar ve saldırganın SSH anahtarı |

## Benzer araçlardan farkı

| | am-i-smithed | [Snyk Agent Scan](https://github.com/snyk/agent-scan) | `npm audit` |
|---|---|---|---|
| Sorduğu soru | Kullandığım bir şey bilinen bir zararlı mı, saldırıya uğradım mı? | Kullandığım bir şey riskli görünüyor mu? | Bağımlılıklarımda bilinen bir sorun var mı? |
| Yöntem | Yayımlanmış kayıtlarla karşılaştırır | İçeriği analiz eder | npm'in kayıtlarıyla karşılaştırır |
| Yeni, bildirilmemiş tehdidi bulur mu | Hayır | Bulabilir | Hayır |
| Verilerin | Bilgisayarında kalır | Skill içeriği ve araç açıklamaları servisine gider | Bağımlılık listesi kayıt sunucusuna gider |
| Gereken | Hiçbir şey | Snyk anahtarı | Kilit dosyası |
| MCP sunucularını başlatır mı | Asla | Etkileşimli taramada, sorarak | Hayır |

Farklı sorulara cevap verirler, birlikte kullanılabilirler.

## Kurulum

| Sende olan | Komut |
|---|---|
| npm | `npx am-i-smithed` |
| pnpm | `pnpm dlx am-i-smithed` |
| Yarn 2+ | `yarn dlx am-i-smithed` |
| Bun | `bunx am-i-smithed` |

[Node.js](https://nodejs.org) 16 ya da üstü veya Bun gerekir. Yarn, bir günden yeni sürümleri reddedebilir. "Bu betiği kabuğuna yapıştır" türünde bir kurulum bilerek yok, çünkü bu saldırılar tam da bu alışkanlığa güveniyor.

Claude Code'da [eklentiyi kurduktan](docs/INSTALL.md) sonra `/am-i-smithed:smith-check` de yazabilirsin. [Aynı beceri](docs/INSTALL.md#codex) Codex'te de çalışır. Ajanın kendisinden şüpheleniyorsan terminal kullan: ele geçirilmiş bir ajan sonuç hakkında yalan söyleyebilir.

### Terminal olmadan

ChatGPT, Claude, Kimi ve tarayıcıdaki diğer sohbetler için, bir skill'i, eklentiyi ya da MCP ayarını **eklemeden önce** kontrol eden [bir sayfa](https://recep-yildiz.github.io/am-i-smithed/) var. Tek bir dosyadır. Çevrimdışı kullanmak için kaydet ya da `npm run page` ile oluşturup `dist/page/index.html` dosyasını aç. Her şey sayfanın içinde olur, güvenlik kuralı bütün bağlantıları yasaklar. Bilgisayarını değil, içine bıraktığını görür. Tarayıcıdaki bir sohbet de bilgisayarını göremez, bu yüzden skill orada işe yaramaz.

## Kullanım

```sh
am-i-smithed                # bu bilgisayar, ajanlarının hatırladığı projeler ve bulunduğun klasör
am-i-smithed ~/projeler     # bir klasördeki tüm git projeleri de
am-i-smithed --here         # ajanlarının hatırladığı projeler olmadan
```

| Seçenek | Sonuç |
|---|---|
| `--details` ya da `--red-pill` | Teknik rapor |
| `--json` | Aynı rapor, betikler için |
| `--lang en` ya da `--lang tr` | Dil. Varsayılan, sistem dilidir. |
| `--package-list <dosya>` | Araçla gelenden [daha yeni bir paket listesi](data/README.md) |
| `--since <rapor>` | Yalnızca eski bir `--json` raporundan bu yana yeni olan, bkz. [düzenli kontrol](docs/WATCH.md) |
| `--list` | Bilinen saldırılar |

Çıkış kodları: `0` iz yok ya da yalnızca zayıf iz, `1` iz bulundu, `2` kontrol yapılamadı.

## Sözler

- **Yalnızca okur, internete bağlanmaz.** Hiçbir şeyi değiştirmez, göndermez, bulduğunu çalıştırmaz. Kaynak kod ağ, program çalıştırma ya da dosya yazma işlevleri kullanmaya başlarsa bir test hata verir.
- **Çıktıda gizli bilgi yok.** Geçmişindeki, hook'larındaki ve MCP sunucularındaki komutlar asla yazdırılmaz.
- **Bağımlılık yok.**
- **Buradaki her iddia** Windows, macOS ve Linux'ta zararsız örneklerle **test ediliyor.** Bkz. [evidence.test.js](test/evidence.test.js), gizlenmiş, bozuk ve kötü niyetli dosyalar için [robust.test.js](test/robust.test.js). Gerçek zararlı yazılımla hiç denenmedi.

## Sınırları

- Yeni ya da bildirilmemiş tehditleri kaçırır. Antivirüs değildir.
- Saldırganlar adları ve dosyaları değiştirir, yalnızca yayımlanmış olanlar bilinir.
- Ajan programının içinde gelen eklentiler listelenmez. Uzak sunucuların ve claude.ai bağlayıcılarının yalnızca adı görünür.
- Projenin yalnızca o an açık olan dalı okunur, GitHub hesabının içine bakılmaz.

## Katkı

Sürekli yeni saldırılar ve ajanlar çıkıyor, bu yüzden her bildirim işe yarar ve çoğu için kod gerekmez: [eksik bir saldırı](../../issues/new?template=attack.yml), [yanlış bir sonuç](../../issues/new?template=wrong-result.yml) ya da [bulunamayan bir ajan](../../issues/new?template=agent.yml). Kurallar ve aracın nasıl güncel kaldığı [CONTRIBUTING.md](CONTRIBUTING.md) dosyasında. Ayrıca bkz. [yol haritası](ROADMAP.md) ve [değişiklikler](CHANGELOG.md) (İngilizce).

## Lisans

[MIT](LICENSE). Bağımsız bir projedir, burada adı geçen şirketlerle ya da filmlerle bağlantısı yoktur.
