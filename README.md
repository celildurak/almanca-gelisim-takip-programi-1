# almanca-gelisim-takip-programi-1
Almanca öğrenme ilerlemesini takip eden tek sayfalık web uygulaması (`index.html`).

- Günlük çalışma kaydı (süre, beceri, etkinlik, not), seri ve 6 aylık takvim
- Haftalık süre ve beceri dengesi grafikleri
- Kelime defteri (renkli der/die/das, toplu ekleme, sesli okuma)
- Aralıklı tekrar (Leitner kutuları) ve der/die/das testi
- A1–C2 dilbilgisi konu listesi, seviye geçmişi, öz değerlendirme
- Yedek alma ve geri yükleme

Claude artifact olarak yayımlandığında veriler hesaba kaydedilir; doğrudan tarayıcıda açıldığında `localStorage` kullanılır.

## Kartlarım (`kartlar/`)

Aralıklı tekrar yöntemiyle çalışan, ücretsiz ve çevrimdışı kullanılabilen kart uygulaması. iPhone'da Safari'den ana ekrana eklenir.

- Desteler, ters kartlar, sesli okuma, geri alma, istatistikler
- `.apkg` / `.colpkg`, metin ve CSV içe aktarma (Anki ilerlemesi korunur, medya alınmaz)
- Veriler cihazda (IndexedDB) durur; yedek JSON olarak indirilir
- `srs.js` zamanlama, `app.js` arayüz, `sw.js` çevrimdışı kopya, `vendor/` üçüncü taraf kütüphaneler (lisanslar `vendor/LICENSES.txt`)
