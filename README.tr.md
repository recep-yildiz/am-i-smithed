<p align="center"><img src="assets/banner.svg" alt="am-i-smithed: Yapay zekâ ajanım ele geçirildi mi?" width="100%"></p>

<p align="center"><a href="README.md">English</a> · <b>Türkçe</b></p>

Ajan Smith kapıyı çalmaz. Güvendiğin birine yaklaşır ve onu kendi kopyasına çevirir.

Yapay zekâ ajanlarına yapılan saldırılar da buna benziyor. İşe yarar görünen bir skill ya da indirdiğin projedeki bir ayar dosyası yetiyor, sonra kendi ajanın başkası için çalışmaya başlıyor.

**am-i-smithed** bilinen saldırıların bıraktığı izleri arar, ne bulduğunu söyler ve ne yapman gerektiğini doğru sırayla anlatır.

```sh
npx github:recep-yildiz/am-i-smithed
```

<p align="center"><img src="assets/demo-tr.svg" alt="Örnek çıktı: LeaderboardCoup saldırısının iki izi ve yapılacaklar" width="100%"></p>

## Tanıdığı saldırılar

| Saldırı | Duyuruldu | Ne yapıyor | Nereye bakılıyor |
|---|---|---|---|
| **LeaderboardCoup** | 21 Aralık 2026 | skills.sh üzerinde yaklaşık 10.000 sahte skill. Windows'ta tarayıcı şifrelerini, oturumları ve kripto cüzdanlarını çalıyor. | Skill klasörleri, komut geçmişi, Windows'ta bırakılan programlar |
| **AI-Hulud** | 10 Aralık 2026 | Ajanların proje açılırken okuduğu ayar dosyalarına saklanan, anahtar çalarak yayılan bir solucan. | Projelerdeki ayar dosyaları, solucanın klasörleri, anahtar izleyicisi |

Her iz, onu yayımlayan araştırmaya bağlı: [JFrog](https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/), [AIR Security](https://www.air.security/blog-posts/ai-hulud) ve [GitGuardian](https://blog.gitguardian.com/ai-hulud-reused-github-accounts/).

## Adımların sırası neden önemli

Bir saldırıdan sonra ilk öneri genelde anahtarları hemen iptal etmektir. AI-Hulud'da bu ters tepebilir: çalınan anahtar geçersiz olunca ev klasörünü sildiği bildirilen bir izleyici kuruyor. Araç bu uyarıyı her şeyden önce gösterir.

## Kurulum

Elinde hangisi varsa onu kullan. Kalıcı bir şey kurman gerekmez.

| Sende olan | Komut |
|---|---|
| npm | `npx github:recep-yildiz/am-i-smithed` |
| pnpm | `pnpm dlx github:recep-yildiz/am-i-smithed` |
| Homebrew | `brew tap recep-yildiz/am-i-smithed https://github.com/recep-yildiz/am-i-smithed`<br>`brew install am-i-smithed` |
| Scoop | `scoop install https://raw.githubusercontent.com/recep-yildiz/am-i-smithed/main/bucket/am-i-smithed.json` |
| Hiçbiri | Sistemine uygun programı [Releases](https://github.com/recep-yildiz/am-i-smithed/releases) sayfasından indir |

npm ve pnpm için [Node.js](https://nodejs.org) 16 ya da üstü gerekir. Homebrew, Scoop ve indirilen programlar başka bir şey istemez.

| Sistem | İndirilebilenler |
|---|---|
| Windows | x64 |
| macOS | Apple silicon, Intel |
| Linux | x64, arm64 ve Alpine için `musl` sürümleri (önce `apk add libstdc++`) |

İndirilen programlar henüz ücretli bir sertifikayla imzalı değil, bu yüzden Windows ya da macOS çalıştırmadan önce sorabilir. Dosyayı sürüm sayfasındaki `SHA256SUMS` ile karşılaştır. "Bu betiği kabuğuna yapıştır" türünde bir kurulum bilerek yok, çünkü bu saldırılar tam da bu alışkanlığa güveniyor.

## Kullanım

```sh
am-i-smithed                # bu bilgisayar ve bulunduğun klasör
am-i-smithed ~/projeler     # bir klasördeki tüm git projeleri de
```

| Seçenek | Sonuç |
|---|---|
| `--lang en` ya da `--lang tr` | Dili seçer. Varsayılan, sistem dilidir. |
| `--json` | Betikler için çıktı |
| `--red-pill` | İz bulunan saldırılar için aracın sınırlarını da gösterir |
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

- Yalnızca yukarıdaki saldırıları tanır.
- LeaderboardCoup yükleyicisi çalıştıktan sonra yerine temiz bir dosya bırakıyor. Araç yayımlanmış olanları tanır, ama başkaları olabilir.
- Her projenin yalnızca o an açık olan dalını okur.
- GitHub hesabının içindeki izleri göremez.
- Antivirüs değildir ve tanımadığı bir skill'in zararlı olup olmadığını söylemez.

## Kapsadığı ajanlar

Claude Code, Codex, Cursor, Gemini CLI, OpenCode ve ortak `.agents` klasöründeki skill'lere, hem kullanıcı klasöründe hem projelerde bakılır. Yükleyici orada saklandığı için gizli klasörler ve `node_modules` da dahildir. WSL'de bağlı Windows diski de kontrol edilir.

## Saldırı ekle

Her saldırı [`campaigns/`](campaigns) içinde bir JSON dosyasıdır. Çoğu için kod yazmak gerekmez. Ayrıntılar [CONTRIBUTING.md](CONTRIBUTING.md) dosyasında (İngilizce).

## Lisans

[MIT](LICENSE). Bağımsız bir projedir, burada adı geçen şirketlerle ya da filmlerle bağlantısı yoktur.
