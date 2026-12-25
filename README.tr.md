<p align="center"><img src="assets/banner.svg" alt="am-i-smithed: Yapay zekâ ajanım ele geçirildi mi? Beş robot sırayla kontrol ediliyor, dördüncüsü zararlı diye işaretleniyor." width="100%"></p>

<p align="center"><a href="README.md">English</a> · <b>Türkçe</b></p>

Ajan Smith kapıyı çalmaz. Güvendiğin birine yaklaşır ve onu kendi kopyasına çevirir.

Yapay zekâ ajanlarına yapılan saldırılar da buna benziyor. İşe yarar görünen bir skill ya da indirdiğin projedeki bir ayar dosyası yetiyor, sonra kendi ajanın başkası için çalışmaya başlıyor.

**am-i-smithed** kullandığın skill, ajan, MCP sunucusu, hook ve eklentileri listeler, aralarında bilinen bir zararlı var mı söyler. Bilinen saldırıların bıraktığı izleri de arar ve ne yapman gerektiğini doğru sırayla anlatır.

```sh
npx am-i-smithed
```

<p align="center"><img src="assets/demo-tr.svg" alt="Örnek çıktı: kullanılanlar arasında zararlı bir skill ve zararlı bir MCP sunucusu" width="100%"></p>

## Nelere bakar

| Kullandığın | Ne karşılaştırılıyor |
|---|---|
| Skill'ler | Dosyaları, ajana çalıştırmasını söylediği paketler ve nereden kurulduğu |
| MCP sunucuları, hook'lar | Başlattıkları npm ya da PyPI paketi |
| Ajanlar, komutlar | Ajana çalıştırmasını söyledikleri paketler |
| Eklentiler | Eklentinin içindeki yukarıdakilerin hepsi. claude.ai hesabından gelen eklentiler de dahil |
| Kurulu npm paketleri | Genel, `npx` ve proje paketlerinin adı ve sürümü |

Nereden geldiği fark etmez: skills.sh, aitmpl.com, bir eklenti mağazası ya da bir arkadaşın. Her biri için cevap ya eşleşmedir ya da **bilinen kayıt yok**. Puan yoktur ve "bilinen kayıt yok" güvenli demek değildir. Uzak MCP sunucuları ve claude.ai bağlayıcıları **kontrol edilemedi** diye listelenir, çünkü bilgisayarında yalnızca adları ya da adresleri vardır.

Paketler, herkese açık [OSV](https://osv.dev) kayıtlarının araçla gelen kopyasıyla karşılaştırılır: yaklaşık 226.000 npm ve 12.000 PyPI paketi. Bu kopya, çalıştırdığın sürüm kadar günceldir.

## Tanıdığı saldırılar

| Saldırı | Duyuruldu | Ne yapıyor | Nereye bakılıyor |
|---|---|---|---|
| **LeaderboardCoup** | 21 Aralık 2026 | skills.sh üzerinde yaklaşık 10.000 sahte skill. Windows'ta tarayıcı şifrelerini, oturumları ve kripto cüzdanlarını çalıyor. | Skill klasörleri, komut geçmişi, Windows'ta bırakılan programlar |
| **AI-Hulud** | 10 Aralık 2026 | Ajanların proje açılırken okuduğu ayar dosyalarına saklanan, anahtar çalarak yayılan bir solucan. | Projelerdeki ayar dosyaları, solucanın klasörleri, anahtar izleyicisi |
| **Sahte Claude Code eklentisi** | 29 Ekim 2026 | Cursor'ın eklenti mağazası birkaç saat boyunca, SSH ile uzaktan erişim açan değiştirilmiş bir eklenti dağıttı. | Eklenti, eklediği SSH anahtarı, başlangıç dosyaları |
| **testmetest** | 26 Ekim 2026 | Ele geçirilen GitHub projelerine ajanlar için başlangıç hook'ları yerleştiren bir solucan. | Projelerdeki ayar dosyaları, solucanın yükü, arka plan servisi |

Her iz, onu yayımlayan araştırmaya bağlı: [JFrog](https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/), [JFrog, testmetest](https://research.jfrog.com/post/beyond-testmetest-42-hijacked-github-repos/), [AIR Security](https://www.air.security/blog-posts/ai-hulud), [GitGuardian](https://blog.gitguardian.com/ai-hulud-reused-github-accounts/) ve [StepSecurity](https://www.stepsecurity.io/blog/claude-code-extension-trojanized).

## Adımların sırası neden önemli

Bir saldırıdan sonra ilk öneri genelde anahtarları hemen iptal etmektir. AI-Hulud ve testmetest'te bu ters tepebilir: AI-Hulud, çalınan anahtar geçersiz olunca ev klasörünü sildiği bildirilen bir izleyici kuruyor. Araç bu uyarıyı her şeyden önce gösterir.

## Kurulum

Elinde hangisi varsa onu kullan. Kalıcı bir şey kurman gerekmez.

| Sende olan | Komut |
|---|---|
| npm | `npx am-i-smithed` |
| pnpm | `pnpm dlx am-i-smithed` |
| Yarn 2+ | `yarn dlx am-i-smithed` |
| Bun | `bunx am-i-smithed` |
| Homebrew, Scoop | [Komutlar burada](docs/INSTALL.md) |
| Hiçbiri | Sistemine uygun programı [Releases](../../releases) sayfasından indir |

npm, pnpm ve Yarn için [Node.js](https://nodejs.org) 16 ya da üstü gerekir. Homebrew, Scoop ve indirilen programlar başka bir şey istemez.

| Sistem | İndirilebilenler |
|---|---|
| Windows | x64 |
| macOS | Apple silicon, Intel |
| Linux | x64, arm64 ve Alpine için `musl` sürümleri (önce `apk add libstdc++`) |

İndirilen programlar henüz ücretli bir sertifikayla imzalı değil, bu yüzden Windows ya da macOS çalıştırmadan önce sorabilir. Dosyayı sürüm sayfasındaki `SHA256SUMS` ile karşılaştır. "Bu betiği kabuğuna yapıştır" türünde bir kurulum bilerek yok, çünkü bu saldırılar tam da bu alışkanlığa güveniyor.

## Ajanının içinden sor

Skill'i bir kez kur, sonra sohbette yaz:

| Ajan | Yazacağın |
|---|---|
| Claude Code | `/am-i-smithed:smith-check` |
| Codex | `$smith-check` |
| ChatGPT masaüstü uygulaması | `@smith-check` |

[Nasıl kurulur](docs/INSTALL.md#inside-an-agent) (İngilizce). Skill aynı komutu çalıştırır ve sonucu açıklar. Bilmen gereken iki şey var:

- Ele geçirilmiş bir ajan sonuç hakkında yalan söyleyebilir. Şüphen varsa `npx am-i-smithed` komutunu terminalde çalıştır.
- Raporu ajan okur, yani içindeki adlar ve dosya yolları ajanını geliştiren şirkete ulaşır. Terminalde hiçbir şey bilgisayardan çıkmaz.

Tarayıcıdaki ChatGPT ve Claude bilgisayarındaki dosyaları göremez, bu yüzden orada çalışmaz.

## Kullanım

```sh
am-i-smithed                # bu bilgisayar ve bulunduğun klasör
am-i-smithed ~/projeler     # bir klasördeki tüm git projeleri de
```

| Seçenek | Sonuç |
|---|---|
| `--lang en` ya da `--lang tr` | Dili seçer. Varsayılan, sistem dilidir. |
| `--json` | Betikler için çıktı |
| `--red-pill` | Her eklentiyi adıyla, her sınırı da listeler |
| `--list` | Bilinen saldırıları listeler |

Çıkış kodları: `0` iz yok ya da yalnızca zayıf iz, `1` iz bulundu, `2` kontrol yapılamadı.

## Asla yapmayacakları

- **Bir şeyi değiştirmek.** Yalnızca dosya okur.
- **İnternete bağlanmak.** Bilgisayarınla ilgili hiçbir şey gönderilmez. (Aracı indiren `npx`'in kendisidir.)
- **Bulduğunu çalıştırmak.** Dosyalar yalnızca veri olarak karşılaştırılır.
- **Komut geçmişini göstermek.** Satır numarasını ve eşleşen adresi görürsün, komutu asla.
- **Başka paketler getirmek.** Hiçbir bağımlılığı yok.

Kaynak kod ağ, program çalıştırma ya da dosya yazma işlevleri kullanmaya başlarsa bu depodaki bir test hata verir.

## Bilemeyecekleri

"Güvendesin" diye bir sonuç bilerek yok.

- Yalnızca yukarıdaki saldırıları ve listesindeki paketleri tanır. Yeni ya da henüz bildirilmemiş bir zararlıyı kaçırır.
- Uzak bir MCP sunucusu ya da claude.ai bağlayıcısı başkasının bilgisayarında çalışır. Araç adını gösterebilir ama içine bakamaz.
- Ajan programının kendi içinde gelen eklentiler ayrı dosyalar değil, programın parçasıdır. Bu yüzden listelenmez.
- npm ve PyPI paketlerini tanır. Docker imajlarını ve indirilen programları tanımaz.
- LeaderboardCoup yükleyicisi çalıştıktan sonra yerine temiz bir dosya bırakıyor. Araç yayımlanmış olanları tanır, ama başkaları olabilir.
- Her projenin yalnızca o an açık olan dalını okur.
- GitHub hesabının içindeki izleri göremez.
- Antivirüs değildir ve tanımadığı bir skill'in zararlı olup olmadığını söylemez.

## Kapsadığı ajanlar

Claude Code, Claude Desktop, Codex, Cursor, Gemini CLI, OpenCode, VS Code, Windsurf (MCP sunucuları) ve ortak `.agents` klasörüne hem kullanıcı klasöründe hem projelerde bakılır. Zararlı yükleyici orada saklandığı için skill'lerin içindeki gizli klasörler ve `node_modules` da dahildir. WSL'de bağlı Windows diski de kontrol edilir.

## Saldırı ekle

Her saldırı [`campaigns/`](campaigns) içinde bir JSON dosyasıdır. Çoğu için kod yazmak gerekmez. Ayrıntılar [CONTRIBUTING.md](CONTRIBUTING.md) dosyasında (İngilizce).

## Lisans

[MIT](LICENSE). Bağımsız bir projedir, burada adı geçen şirketlerle ya da filmlerle bağlantısı yoktur.
