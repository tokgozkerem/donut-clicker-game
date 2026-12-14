# Donut Clicker 1.7.0 | Üretim hedefleri

> Arşiv · Bu ilk taslak sürüm öncesindeki önerileri içerir. Mağazadaki Production düğmesi 1.7.0 ile kaldırıldı. Uygulanan Factory V2 kuralları [README](README.md) içinde.

14 Aralık 2026 · Taslak · İncelenen sürüm 1.6.0 (`0d5ff40`). Önceki [sistem planının](SYSTEMS_INTEGRATION_PLAN.md) devamı. Aşağıdaki değişiklikler henüz uygulanmadı.

## Tasarım kararı

Oyuncu tek hedef seçsin. Oyun sıradaki engeli göstersin, gereken stoğu otomatik satıştan korusun ve harcama kararını oyuncuya bıraksın. Başarı ölçüsü, oyuncunun ilk Cream Batch'i dışarıdan yardım almadan hazırlayabilmesi ve bunun için nelerden vazgeçtiğini açıklayabilmesi.

1.6.0'ın güçlü yanı aynı malzemenin gerçek alternatifleri olması. Süt hemen satılabilir, Milk Glaze için kullanılabilir veya Cream'e dönüşebilir. Tek hat ve tek aktif tarif bu seçime ağırlık katıyor. Ekipmanın Prestige sonrasında kalması uzun vadeli hedef sağlıyor. Bunları koru. Eksik taraf, oyunun bu kararları altı sekme boyunca tutarlı takip edememesi.

## Kanıt ve öncelik

İlk üç bulgu mevcut sınıflar üzerinde kontrollü durumlarla tekrarlandı. Son ikisi kod incelemesinden çıkan tasarım değerlendirmesi. Gerçek oyuncu davranışı ve uzun vadeli denge henüz ölçülmedi.

- **P0 · Yanlış hazır bilgisi.** 1 Farm, Baker, 1 süt, 1 Dough ve Mine yokken Milk Glaze sabitlenirse `goalLabel()` “Ready” diyor. `canBake()` işlemi reddediyor. 5 Farm ve Mine gerekiyor. Malzeme yeterliliği ile işlem uygunluğu ayrı hesaplanıyor.
- **P1 · Ara ürün kayboluyor.** Cream Batch sabit, Cream yok, 1 süt var. `reserved("milk")` sıfır. Satış kuralı bu sütü alabilir. Cream siparişini ayrıca sabitlemek asıl hedefi değiştiriyor. Bu, mevcut tek aşamalı rezerv tasarımının sınırı.
- **P1 · Festival hazırlığı.** 1 Farm, Baker, Factory, Portal, 1 Cream, 2 bal, 1 süt, 1 Dough, 0 yumurta ile Bakery başlatılabiliyor. Depozitodan sonra dört tarif de o anda yapılamıyor. Mevcut uyarı ve iptal/iade faydalı. Hazırlıksız başlama tercihi korunmalı.
- **P1 · Görünmeyen öncelikler.** Sabit hedef varken `statusLabel()` festival sayacını gizliyor. Dispatch başarısız olduğunda rezerv, minimum miktar ve sözleşme şartı aynı genel mesajı üretebiliyor.
- **P2 · Tekrar değeri.** İki festival aynı kalıcı rozet bayrağını ve sonraki tarife aynı 60 saniyeyi veriyor. Hazır tarifle Bakery anında bitebilir. Industry yeni işin tamamlanmasını bekliyor. Hangi yolun baskın olduğu ölçülmeden ödülleri değiştirme.

## Örnek oturum

Oyuncuda Baker, Farm, Factory, Logistic Center, 1 Dough ve 1 süt var. Cream yok. Süt satış kuralının alt sınırı 1, saklama miktarı 0.

1. Cream Batch kartında mevcut Pin goal seçilir. Üst satır “Cream Batch · Süt 1/2 · Çiftliğe git” gösterir. İnek yoksa Barn'daki eksik hayvanı belirtir. Dispatch neden satmadığını açıklar.
2. İkinci süt gelince aynı satır “Cream üret · 2 süt · 90 sn” olur. Tıklama Factory kartına götürür. Sipariş yalnız açık onayla verilir.
3. Sipariş verildiğinde hedef Cream Batch kalır. İki süt zaten harcandı. Bir sonraki süt satılabilir. Kuyrukta önünde iş varsa toplam bekleme gösterilir.
4. Cream hazırken başka tarif aktifse kalan süre görünür. Engel kalkınca “Cream Batch hazır” görünür. Oyuncu etkinleştirince hedef temizlenir. Etki bitince mevcut gerçek ek kazanç bildirimi kullanılır.

## Aşama 1 · 1.6.1 doğruluk düzeltmesi

- `production-network.js` içinde her işlem için mevcut kontrolü neden döndürebilecek biçimde düzenle. Kart, sabit hedef ve işlem aynı koşulları kullansın. Görünüm metni `production-panel.js` içinde kalsın. Tıklamada zamanı ilerlettikten sonra tekrar doğrula. Başarısız kontrolde hiçbir stok değişmesin.
- Öncelik sırası bina ve açılma şartı, aktif tarif veya dolu hat, eksik malzeme, hazır. Birden çok engel varsa kart hepsini, kompakt satır ilkini göstersin. Sözleşmede “Stok tamam” ile “Kabul edilebilir” ayrımını koru.
- Sabit hedef festival saatini örtmesin. Production düğmesinde etkinlik sayacı, panel içinde hedef ve etkinlik ayrı görünsün. Sabit sözleşmede de Portal'a erişim kalsın.
- Kabul testi olarak 1 ve 5 Farm, Mine var/yok, başka aktif tarif, dolu sıra, dolu ürün deposu ve süresi biten sözleşmeyi dene. Eylem reddediliyorsa “Ready” görünmesin. Ekonomi ve kayıt biçimi değişmesin.

## Aşama 2 · 1.7.0 hedef takibi

### Farm, Baker, Mine ve Factory

Mevcut panelin üstüne tek satırlık hedef alanı ekle. Yeni sekme açma. Eksik bina için mağazaya, malzeme için ilgili üreticiye, hazır işlem için karta odaklan. Rastgele Baker çekilişinde sonraki çekiliş süresini göster. Belirli malzemenin gelişini garanti etme.

`specials`, `jobs` ve `gear` tanımlarını kullan. Şu an tek ara ürün katmanı yeterli. Her ara ürün için üretilecek adet = max(0, gereken − depodaki − kuyruktaki). Yalnız bu adet için ham girdi hesapla. Örneğin Cold Storage için 2 Alloy ve 2 Gold gerekir. 1 Alloy stoktaysa kalan ihtiyaç 6 Copper, 2 Iron ve 2 Gold. İkinci Alloy sıradaysa tekrar cevher isteme. Bekleyen iş iptalinde ihtiyacı yeniden hesapla.

Sabit hedef manuel harcamayı kilitlemez. Çakışan harcamada hangi hedefin ne kadar geriye düşeceğini göster. Egg Glaze malzemesi ve Honey Rush hedefi bugün panel seçimidir. Yeniden yüklemede seçimi görünür kıl, otomatik tüketme. Bu sürümde kayıt şemasına yeni seçim alanı ekleme.

### Logistic Center

- Mevcut en yüksek saklama miktarına hedefin çiftlik girdisini bir kez ekle. Hem %80 otomatik satış hem Dispatch aynı hesabı kullansın. Kesirli stoğu tüketme, tam satılabilir miktarı aşağı yuvarla. Hedef değişince eski rezerv kalksın.
- Kural altında somut açıklama göster. Örnek “5 süt · 2 hedef · 1 sakla · 2 satılabilir · minimum 3”. Sözleşmelerde uygun ilan yok, aktif slot dolu ve eksik ürün ayrımını göster. Yeni kontrol sıklığı ekleme.
- Çevrimdışı sevkiyat, otomatik satın alma ve otomatik pişirme açma. Tek aktif dakikada en fazla bir sevkiyat kuralını koru.

### Power Plant

Seçimin bedelini aynı kartta göster. Örneğin ekipmansız yeni Alloy işi 120 saniye sürer. Hatta enerji verilirse 96 saniye sürer. Oyuncu 24 saniye kazanır. Mevcut bağlantı standart 1.000 donut/sn üreten binadaysa 96 saniye boyunca vazgeçilen üretim, şartlar sabitken 7.680 donut. Bu bir tahmin. Bağlantı otomatik geri dönmez.

Hesabı kalan iş, sıra, mevcut bağlantı ve 60 saniyelik değiştirme kilidinden üret. Precision Roller etkisini mevcut işe ikinci kez uygulama. İş yokken hız kazancı önerme. Güç oranlarını değiştirme.

### Portal

Depozito sonrası stoğu harcamadan hesapla. Bakery için uygun tarif ve eksik girdiyi, Industry için yeni siparişe yer açılma süresini ve ilk olası bitişi göster. Hazırlık düğmesi ilgili karta götürsün. Hazır olmayan oyuncu açık uyarıyla yine başlayabilsin. Etkinlik başlamadan verilen siparişler sayılmasın. İade bekliyorsa gerekli boş kapasiteyi yaz.

İlk sürümde yeni ödül ekleme. İki rota da benzer sıklıkta seçiliyor fakat ilk rozetten sonra tekrar azalıyorsa ayrı rota ustalıklarını kozmetik hedef olarak dene. Bir rota sürekli eleniyorsa önce maliyeti ve hazırlık süresini incele.

## Yayın kararı

1. **Doğruluk.** `scripts/check-production.cjs` içine yukarıdaki üç örneği, iki kuralda aynı ürün rezervini, sipariş iptalini, hedef değiştirmeyi ve dolu iade deposunu ekle. Eski kayıt, ikinci sekme, Prestige ve çevrimdışı dönüş testlerini koru.
2. **Oynanabilirlik.** Aynı başlangıç kaydında en az 5 yeni oyuncuya Cream Batch hazırlama, saklanan sütü açıklama ve festivali tamamlama görevleri ver. Önerilen eşik her görevde en az 4 kişinin yönlendirmesiz başarması. Bekleme süresini menüde kaybolma süresinden ayrı ölç. Küçük grup sonuçlarını genel oyuncu istatistiği sayma.
3. **Denge.** Önceki plan §8'deki 30 sabit başlangıcı 1.6.0 ile karşılaştır. Hedef kullanmayan oyuncuda aynı girdiler aynı geliri vermeli. İlk Prestige ortancası %20'den fazla hızlanırsa nedeni araştır. Ödül değişikliğini ayrı test et.
4. **Akıcılık.** Yeni zamanlayıcı kurma. Kapalı panelde tüm kartları hesaplama. Hedef maliyetini stok, sıra veya seçim değiştiğinde güncelle. 1.6.0 ile aynı Chrome profilinde 4 kat CPU yavaşlatma altında panel açık ve kapalı 5 × 60 saniye karşılaştır. p95 kare süresi ve 50 ms üzeri kareleri raporla. Tekrarlanan gerilemede yayını durdur.

Önce 1.6.1'i bağımsız yayınla. Ardından Cream Batch akışını uçtan uca doğrula, aynı hesabı ekipmana genişlet. Enerji ve festival karşılaştırmalarını son aşamada ekle. Yeni para birimi, bina, ikinci üretim hattı ve kalıcı güç artışları bu planın dışında.
