# Factory | Üretim hattı

> Arşiv · Bu ilk taslak sürüm öncesindeki önerileri içerir. Mağazadaki Production düğmesi 1.7.0 ile kaldırıldı. Uygulanan Factory V2 kuralları [README](README.md) içinde.

14 Aralık 2026 · Tasarım taslağı · 1.6.0 (`0d5ff40`) üzerine. Bu aşama yalnız Factory'yi kapsar. [Genel plandaki](PRODUCTION_1_7_PLAN.md) diğer sistemler bekler. Production düğmesi ve içindeki Factory sekmesi çalışmaya devam eder.

## Oyuncuya verilen karar

Factory satın almak zaten 255 donut/sn kazandırıyor. Fabrikanın ikinci işi, Farm ve Mine stoklarını başka binaların kullanabileceği ürünlere dönüştürmek. Paneli açan oyuncu üç soruyu hızla yanıtlayabilmeli.

- **Neye ihtiyacım var?** Sabitlediğim Cold Storage için 2 Alloy ve 2 Gold gerekiyor. 1 Alloy hatta. Gelecek ürün depodaki miktardan ayrı sayılıyor.
- **Sırada ne olsun?** İkinci Alloy ekipmanı tamamlar. Cream seçersem Baker için stok hazırlayabilirim. Birini seçmek diğerini geciktirir. İşi sıraya almak girdiyi hemen harcar.
- **Beklemek mi, üretimden vazgeçmek mi?** Festivalin bitmesine 45 saniye, uygun işin bitmesine 60 saniye varsa Rush anlamlı. Aciliyet yoksa normal üretim daha kazançlı. Fabrikayı açmayan oyuncunun geliri değişmez.

## Görsel düzen ve giriş

Satın alınmış Factory görseli Baker gibi alttaki `#footer-container` içinde `#factory-panel` açar. Kartın fiyat ve adet alanı satın almaya devam eder. Satın alınmamış binanın davranışı korunur. Görsel tek klavye odağı alır, Enter ve Space ile çalışır. Kapatma ve Escape odağı girişe döndürür. Production üzerinden eski sekmeye giriş korunur.

Mevcut kahverengi gövde, altın zaman göstergeleri, krem yazılar ve yeşil sipariş düğmesi. 1440 px ekranda mevcut %56 genişlik yaklaşık 806 px. İki sütun daraldığında önce hat, sonra sipariş görünür. Üstte Factory simgesi ve yalnız Factory binalarının toplam anlık donut/sn değeri. Taslaktaki tek fabrikalı örnekte bu değer 255. Canlı sürümde oyun yazı tipi ve standart kapatma kontrolü kullanılır.

| Alan | Gösterim ve davranış |
|---|---|
| Sol · aktif hat | Ürün, kalan süre, ilerleme, Rush maliyeti. Boşsa son ürünü üretmeye teşvik eden kısa açıklama. |
| Sol · bekleyen iş | Ödenmiş girdiler, başlama süresi, iptal ve iade önizlemesi. İade sığmıyorsa eksik kapasiteyi göster, işi koru. |
| Sağ · yeni emir | Alloy ve Cream seçimi, stok/gereken, depodaki ürün, toplam bitiş süresi. Dolu hatta veya depoda nedenini yaz. |
| Alt · hedef | Sabit ekipman veya tarif için depodaki, yolda olan ve eksik miktarı ayır. Tamamlanınca Workshop veya Baker'a tek geçiş. Hedef yoksa seçilen ürünün kullanım alanını göster. |
| Festival sırasında | Yalnız etkinliğe uygun siparişe işaret koy. Etkinlikten önce başlayan işin sayılmayacağını açıkla. Aktif oyun süresiyle çevrimdışı tahmini karıştırma. |

Mevcut factory, alloy, cream, processingBoost, coldStorage, copper, iron ve farmCow görselleri yeterli. Prototipte saat elle ilerler. Hedef, envanter ve üretim hızı örnek veridir. Oyunda ikinci saat, deneme kontrolleri veya otomatik sipariş olmayacak.

## Derinlik için iki adım

### A · Önce görünür kararlar, ekonomi aynı

1. Mevcut tek aktif iş ve tek bekleme yeri kalsın. Cream 2 süt ve 90 saniye, Alloy 6 Copper, 2 Iron ve 120 saniye. Depo ürün başına 10. Bekleyen ve çalışan işler çıktı yerini şimdiden ayırır.
2. Mine fiyatlarını kullanarak Alloy için “Bu cevherleri şimdi satsan yaklaşık X donut” göster. Mevcut satış hesabındaki yuvarlama ve sınırları kullan. Cream için 2 sütün satış alternatifini göster. İşlenmiş ürüne uydurma satış fiyatı verme. Değeri, hangi tarifi veya ekipmanı açtığından anlaşılır.
3. Örnek olarak Cold Storage için 1 Alloy sıradaysa ikinci Alloy hâlâ gerekir. 2 Alloy yoldaysa yeni siparişe ihtiyaç yoktur. Fazla üretimi yasaklama. Hedefe kalan miktar = max(0, gereken − stok − yoldaki). Ekipman yalnız stokla yapılabilir. Bu adımda otomatik satış rezervlerini değiştirme.
4. Eksik malzeme satırı Farm veya Mine açar. Geri dönüşte ürün seçimi korunur. Gidiş, alışveriş ya da sipariş vermez. Sadece bakmak için hedef değiştirmek gerekmez.

### B · Rush deneyi, değerler kesinleşmedi

- Oyuncu yalnız çalışan işi bir kez hızlandırabilir. Onaydan önce normal süre, hızlandırılmış süre ve tahmini vazgeçilen donut görünür. Süre kazanımı ekranda sıfıra yuvarlanıyorsa teklif gizlenir. Etki mevcut işle biter. Bekleyen iş standart başlar.
- Deneme katsayısı işlem hızında ×1,5. Bedel, **tek bir Factory'nin** geçerli donut/sn katkısının yarısı. 20 Factory varsa toplam Factory gelirinin %2,5'i. Bakiyeden ödeme alınmaz. Üretim her zaman pozitiftir. Geçici bonus biter veya yükseltme alınırsa gerçek bedel o andan itibaren değişir.
- Hesap örneği, güç bağlantısı ve Roller yok. 60 saniye iş kalmışken Rush ile 40 saniye sürer. Tek Factory 255 donut/sn ise vazgeçilen tahmini gelir 127,5 × 40 = 5.100 donut. Bitişte hız ve gelir otomatik döner. 45 saniyelik festival örneğinde oyuncu 5 saniye payla yetişebilir.
- Roller yeni işin gereken emeğini bir kez %10 azaltır. Power Plant hatta bağlıysa mevcut hız ×1,25. İkisiyle yeni Alloy 108 / 1,25 = 86,4 saniye, Rush ile 57,6 saniye. Süreyi yalnız gösterimde yuvarla. Hız değişince kalan emeği yeniden ölçekleme.
- Ana denge riski çok Factory sahibi oyuncular için bedelin önemsizleşmesi. 1, 10 ve 50 Factory ile hem festival içinde hem dışında dene. Her durumda Rush seçiliyorsa önce bedeli sınırlı sayıda Factory'ye yaymayı dene. Standart üretimi zayıflatma. İkinci hat, bakım, arıza ve yeni para birimi ekleme.

## Teknik sınırlar

- **Giriş.** `production-panel.js` içindeki bina görseli dinleyicisinden yalnız Factory'yi çıkar. `script.js` içinde mevcut `openPanel` ve `closePanel` akışına bağla. Aynı tık hem satın alma hem iki panel açma üretmemeli. Production'daki diğer girişleri taşıma.
- **Tek veri kaynağı.** `production-network.js` içindeki `jobs`, `state.queue`, `state.products`, `order()`, `cancelWaiting()`, `room()` ve `work()` korunur. Yeni panelde kopya envanter veya süre bulunmaz. İki görünüm aynı sipariş uygunluğu, bekleme süresi ve iade nedenini okur. Yeni `factory-panel.js` yalnız görünüm, seçim ve kullanıcı eylemlerinden sorumlu olur.
- **Tek işlem yolu.** Mevcut ProductionPanel.act içindeki sipariş ve iptal akışının kayıt sahipliği, zaman uzlaştırma, tekrar doğrulama, mutasyon, ekran yenileme ve kayıt adımlarını ortaklaştır. Eski sekmeden yapılan işlem yeni panelde anında görünür. İkinci sekme yalnız okur.
- **Saat.** A adımında kayıt değişmez. B adımında Rush yalnız aktif işe aittir. Ortak hız getter'ını tüm kuyruğa uygulama. Her iş için kendi hızını kullan. `boundaries()` ve `advance()` aynı etkin hızla çalışır. İş bitişinde sonraki zaman parçasından önce üretim önbelleğini geçersiz kıl. Çevrimdışı gelir kaybı ve iş ilerlemesi aynı ekonomik saniyeyi kullanır. Festival saati mevcut aktif süre kuralını korur.
- **Gelir.** `script.js` içindeki bina üretim hesabında yalnız Factory katkısını azalt. Cream Batch'in gerçek ek kazancını da aynı oranla düzelt. Güç ve özel tarifi iki kez uygulama. Standart üretim karşılaştırmalarını, görevleri ve Prestige hesabını ayrıca doğrula.
- **Kayıt.** B için aktif işte Rush durumunu ve ilerleme çubuğu için başlangıç emeğini doğrula. Şema 2'de eski işin başlangıç emeği kesin bilinemez. Bu iş bitene kadar yalnız kalan süreyi göster. Eski istemcinin yeni durumla yanlış gelir hesaplamasını engellemek için sürümlü geçiş, yedek ve geri dönüş testini B yayın şartı yap. Eski işler normal modda devam eder. Prestige kuyruğu temizler.
- **Performans.** Mevcut yenileme çevriminde yalnız açık panelin değişen alanlarını güncelle. Ürün seçimi, odak ve kaydırma korunur. Yeni interval yok. Hareket yalnız aktif ilerleme ve iş bitişinde. Azaltılmış hareket tercihini uygula.

## Kabul sırası

1. A prototipinde oyuncu ilk bakışta çalışan işi, bekleme yerini ve ikinci Alloy'un Cold Storage'ı ne zaman açacağını açıklayabilmeli. Üç kişiyle gözlemle. Yanlış anlaşılan etiketi düzelt.
2. A entegrasyonunda görsel tıklama, normal ve toplu satın alma, iki görünüm arasında sipariş ve iptal, dolu depo, iade, ikinci sekme, eski kayıt ve Prestige testleri geçmeli. Aynı eylem dizisinde 1.6.0 ile aynı stok ve gelir beklenir.
3. B ayrı deneme. Rush açıkken tekrar tıklama, iş bitişiyle aynı anda tıklama, sıradaki aynı ürün, güç değişimi, Roller, Cream Batch bitişi, 12 saatlik dönüş, kayıt yükleme ve festival sınırı test edilir. Tek uzun adım ile bölünmüş adımlar aynı sonucu vermeli. Eski Production sekmesinde Rush durumu ve doğru süre görünmeli.
4. A tek başına yayınlanabilir. B karar üretmiyorsa veya ekonomi testlerini geçmiyorsa bekler. Diğer binaların tasarımı bu çalışmaya dahil değil.
