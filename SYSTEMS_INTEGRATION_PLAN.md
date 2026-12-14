# Donut Clicker | Sistemler arası bağlantılar

**Durum:** 14 Aralık 2026 itibarıyla 1.6.0 yerelde uygulandı. Güncel durum §10’da. İlk taslak tarihi 13 Aralık 2026. İncelenen sürüm 1.5.5, commit `a2b90fe`.

**Kapsam:** Farm, Baker, Mine, Factory, Logistic Center, Power Plant ve Portal. Masaüstü öncelikli. Oyundaki adlar İngilizce, plan Türkçe.

**Sonraki oturum:** Önce §10, ardından §1, §2 ve §9 bölümlerini oku. Sonra `git diff a2b90fe HEAD -- script.js game-content.js index.html styles.css` ile değişen kuralları doğrula. Yeni göç veya push öncesi kayıt uyumluluğunu tekrar test et.

## 1. Oyuncuya ne kazandırıyoruz?

Oyuncu, her dönüşünde stoklarına bakıp tek bir anlamlı karar verebilmeli. “Yumurtaları şimdi satarsam Mine alabiliyorum. Birini saklarsam Farm üretimimi hızlandırabilirim. Hangisi beni hedefime önce ulaştırır?” Kararı sonuçlandırmak için yedi panel dolaşması gerekmemeli.

- **Kısa oturum:** Hazır malzemeyi kullan, sonucu hemen gör, bir sonraki hedefi sabitle.
- **Uzun oturum:** İşleme sırasını ve sevkiyatı düzenle, enerjiyi yönlendir, hazır olduğunda etkinliğe gir.
- **Seyrek oynayan:** Çevrimdışı biriken kaynakları dönünce değerlendir. Süreli ödül kendi kendine başlamasın. Kaçırılan gün ceza yaratmasın.
- **Sadece tıklayan:** Mevcut bina, upgrade ve Prestige yolu aynen çalışsın. Enerji kesintisi, bozulma, zorunlu günlük giriş veya üretim cezası eklenmesin.

Başarı ölçütü yeni menü sayısı değil. Oyuncu hangi ürünü neden sakladığını, ne zaman hazır olacağını ve harcadığında ne kazanacağını tahmin edebilmeli.

## 2. İlk oynanabilir bölüm

**Tek başına yayınlanabilecek kapsam:** Farm + Baker, tek süreli tarif, stok önizlemesi ve etkisinin ölçümü. Factory veya yeni para birimi gerekmez.

1. En az 1 Baker ve 1 Farm olunca Recipe Book içinde **Specials** sekmesi açılır. İlk kez “Egg Glaze” kartı belirir. Tavuk yoksa “Get a chicken” doğrudan Barn'a gider. Kendiliğinden satın alma yapılmaz.
2. Bir tavuk temel hızda 45 saniyede 1 yumurta üretir. Baker başına 300 üretim saniyesinde 2 rastgele malzeme gelir. İlk tarif 1 yumurta ve oyuncunun seçtiği 1 Baker malzemesini kabul eder. Böylece ilk döngüde kötü çekiliş ilerlemeyi durdurmaz. Nadir Chocolate varsayılan seçilmez, eldeki tek seçenekse ayrıca belirtilir.
3. Kartta stok, eksik miktar, doğrudan satış değeri, etkilenen bina, mevcut hız, yeni hız ve süre görünür. Sabit hızla tahmin yapılır. Rastgele düşüş için kesin hazır olma saati verilmez.
4. **Bake & activate** tek işlemde malzemeyi düşer ve bonusu başlatır. Başka özel tarif etkinse düğme kalan süreyi gösterir. Kuyruk, üst üste ekleme ve mevcut bonusu yanlışlıkla silme yok.
5. Mağazada Farm satırındaki küçük simge ve bilgi kutusu artışı gösterir. Süre bitince tek satır sonuç verilir. “Egg Glaze earned 126 extra donuts.” Gerçek katkı oyun hesabından alınır, tekrar bakiyeye eklenmez.
6. Oyuncu ikinci hedef olarak Milk Glaze'i sabitleyebilir. 5 Farm, inek ve süt ihtiyacı görünür. Hedef kendi başına harcama yapmaz.

### İlk kararın sayısal kontrolü

1 Farm, upgrade ve diğer bonuslar yok. Üretim 7 donut/sn. Egg Glaze için öneri 120 saniye boyunca Farm donut üretimine +%15. Ek kazanç 7 × 0,15 × 120 = **126 donut**. Aynı yumurtanın temel satış değeri, trait ve Mastery olmadan, floor(60 × 1,08) = **64 donut**. Fark 62 donut. Baker malzemesinin başka tarifteki değeri ve hayvan giderleri bu farktan düşülmediği için buna net kâr denmez.

Oyuncu hemen ayrılırsa temel %25 çevrimdışı verimle aynı 120 saniye yaklaşık **31,5 ekstra donut** getirir. Bu durumda satış öne geçebilir. Aktivasyon öncesi süre davranışı açık yazılmalı. Güçlü bir görev çarpanı varken veya birden çok Farm sahibi olunca sonuç tekrar değişir.

## 3. Mevcut kurallar ve korunacak sınırlar

| Sistem | Bugünkü davranış | Tasarım sonucu |
|---|---|---|
| Farm | Yumurta 1, süt 5, bal 25 Farm'da erişilebilir. Stok kesirli birikir. Kapasite Mastery ve trait ile değişir. | Tüketim tam adetle yapılır, küsurat korunur. 5 Farm sahibi olmak süt sahibi olmak anlamına gelmez. |
| Contracts | 5/10/25 Farm'da kademeler açılır. En fazla 2 aktif iş. Malzeme kabulde düşer, iş süre sonunda kendiliğinden tamamlanır. | Logistic Center bitmiş işe ikinci ödeme üretmez. Otomatik teslimatın gerçek işi uygun siparişi seçip göndermektir. |
| Baker | Dough, Sugar ve Chocolate üretir. Mevcut tariflerin malzeme maliyeti katlanır, bina bonusları kalıcıdır. | Specials ayrı tanımlanır. Sabit bedelle tüketilir. Eski tarif sayacı, kayıt anahtarları ve üretim ödülü değişmez. |
| Mine | Her Mine başına 60 üretim saniyesinde 5 cevher. Copper, Iron, Gold, Diamond. Alım ve satış aynı 10 işlem hakkına bağlıdır. | Ekipman eldeki cevheri kullanır. Piyasadan otomatik alım yok. Ekipman üretimi piyasa hakkı yenilemez. |
| Factory, Logistic Center, Power Plant, Portal | Temel üretim ve upgrade zincirleri var. İlk bina fiyatları sırasıyla 176.000, 1.927.200, 21.090.250 ve 27.650.200.500. | İlgili ilk bina paneli açar. Malzeme eksikse kaynağı gösterir. İleri sistemler erken oyunun şartı olamaz. |
| Zaman ve kayıt | Çevrimdışı temel verim %25, üst sınır 12 saat. Kayıt şeması 1, yerel yedek ve sekme yazma koruması var. | Yeni zamanlayıcı döngüsü kurulmaz. Aynı geçen süre yalnız bir kez hesaplanır. |

Bu tablodaki değerler mevcut koddan. Aşağıdaki maliyetler, ödüller ve süreler **ilk deneme değerleri**. Denge testi yapılmadan canlı değer kabul edilmez.

## 4. Yedi sistem nasıl birlikte çalışır?

### 4.1 Farm ve Baker | Sat, teslim et veya pişir

| Özel tarif | Maliyet | Etki | Açılma |
|---|---|---|---|
| Egg Glaze | 1 egg + 1 seçili Baker malzemesi | Farm donut üretimi +%15, 120 sn | 1 Baker ve 1 Farm |
| Milk Glaze | 1 milk + 1 Dough | Mine donut üretimi +%15, 180 sn | 5 Farm, Baker ve Mine |
| Honey Rush | 2 honey + 1 Sugar | Sahip olunan tek bir binanın donut üretimi +%10, 180 sn | 25 Farm ve Baker |
| Cream Batch | 1 Cream + 1 Dough | Factory donut üretimi +%20, 240 sn | İlk Cream ve Baker |

- Malzeme üretimi ile donut üretimi ayrılır. Milk Glaze fazladan cevher üretmez. Yumurta veren hayvanlar kendi bonuslarının girdisini hızlandırmaz.
- Sabit tarif hedefi olmayan oyuncuya aktivasyon açılmaz. Honey Rush için bina ve beklenen ek donut/sn seçmeden harcama yapılamaz. Cursor ilk sürümde hedef dışı.
- İkinci tarif, 5 Farm'da başlayan sözleşmelerle aynı sütü kullanır. Kartta “Bu işlemden sonra sabitlenmiş sözleşme için 1 süt eksik kalır” uyarısı verilir. Aktif sözleşmenin bedeli tekrar rezerve edilmez.
- İleri oyunda birikmiş stok sürekli bonusu ucuzlatabilir. Önce fiilî kullanım oranı ölçülür. Gerekirse tek tarife kısa bekleme eklenir. Mevcut tariflerdeki maliyet katlaması kopyalanmaz.

### 4.2 Factory | Tek işlem hattı, iki farklı öncelik

İlk Factory ile bir makine, bir çalışan iş ve bir bekleyen iş açılır. Birden çok Factory mevcut donut gelirini artırmaya devam eder. İlk sürümde yeni makineler çoğalmaz.

| İş | Girdi | Üretim süresi | Çıktı ve kullanım |
|---|---|---:|---|
| Cream | 2 milk | 90 sn | 1 Cream. Cream Batch veya Portal siparişi |
| Alloy | 6 Copper + 2 Iron | 120 sn | 1 Alloy. Kalıcı ekipman veya Portal siparişi |

**Karar:** Hemen kullanılabilir üretim bonusu için süt mü işlenecek, sonraki Prestige'e taşınan ekipman için cevher mi? Her iki ürünün de ilk tüketicisiyle aynı gün açılması gerekir. Hiçbir ürünü kullanım alanı olmadan yayınlama.

- Sipariş verildiğinde girdiler tek işlemde alınır. Bekleyen iş dahil her iş bir çıktı yeri ayırır. Her ürünün kapasitesi 10. Doluyken girdi alınmaz. Tamamlanınca çıktı doğrudan depoya girer.
- Bekleyen iş iptalinde girdilerin tamamı sığabiliyorsa iade edilir. Sığmıyorsa önce yer açılması istenir. Aktif iş iptal edilemez. Bu kural siparişten önce görünür.
- Çevrimdışında yalnızca verilmiş işler ilerler. İki iş arasında kalan süre kaybolmaz. Otomatik tekrar, ayrı yakıt ve bakım maliyeti yok.

### 4.3 Mine | Kalıcı ekipman, sınırlı güç

Mine panelinde **Workshop** açılır. İlk Mine ile maliyetler incelenebilir. İlk Alloy için Factory gerekir. Nadir cevher ilk ekipmanın ön koşulu olamaz.

| Ekipman | Bir defalık bedel | Kalıcı yarar |
|---|---|---|
| Precision Roller | 1 Alloy + 4 Copper | Factory iş süreleri %10 azalır |
| Cold Storage | 2 Alloy + 2 Gold | Egg, milk ve honey kapasitesine 5'er birim ekler |
| Dispatch Scanner | 3 Alloy + 1 Diamond | İkinci otomasyon kuralı açılır, toplam sevkiyat sıklığı artmaz |

Ekipmanlar benzersiz ve kalıcıdır. Yeni turda ilgili bina açılınca yeniden devreye girer. Tekrar üretim, söküp satma, dayanıklılık ve rastgele kalite yok. Süre indirimi yalnız yeni siparişe yazılır. Depo bonusu mevcut kapasite hesabından sonra bir defa eklenir. Tarayıcı yeniden açıldığında tekrar eklenmez.

### 4.4 Logistic Center | Oyuncunun kurduğu sevkiyat kuralı

İlk Logistic Center tek kural açar. Varsayılan kapalı. Oyuncu **sözleşme gönder** veya **fazlayı sat** seçer. Her 60 aktif oyun saniyesinde toplam en çok bir işlem. İki kural varsa oyuncunun sırası izlenir. İlk uygun işlemden sonra durulur. Sonuçta tarih, miktar ve bekleme nedeni görünür.

- **Sözleşme:** Yalnız oyuncunun izin verdiği sözleşme türleri, ürünler ve miktar sınırları kullanılır. Boş aktif yer ve tüm girdiler gerekir. Tahtadaki ilk uygun iş seçilir. Yenileme, iptal ve tekrar ödül alma yok.
- **Satış:** Tek seçili Farm ürününün korunan stok üstündeki tam kısmını tek seferde satar. En az parti miktarı ayarlanır. Cevher, Baker malzemesi, işlenmiş ürün ve hayvan satışına dokunmaz.
- **Örnek:** 8,6 milk, minimum stok 3, sabitlenmiş tarif için 2 ek milk, en küçük parti 2. Satılabilir miktar floor(8,6 − 3 − 2) = 3. Depoda 5,6 kalır. Minimum stok ve hedef payı arayüzde ayrı gösterilir. Miktar 1 olsaydı satış beklerdi.
- **Manuel kontrol:** Otomasyon koruması yalnız otomasyon için. Manuel satış, korunan miktara iniyorsa önizleme gösterir. Hazır hedef kullanıldığında o hedefin payı bırakılır.
- **İstismar önlemi:** Mevcut `sellGoods` tüm tam stoku satar, işlem başına XP ve bazı trait ödülleri verir. Ortak satış hesabına miktar eklenir. Otomatik satış normal birim fiyat ve satış istatistiğini kullanır, işlem sayısına bağlı XP, Generous sayacı ve iade üretmez. Fark kurulumda belirtilir. Mevcut manuel ödüller korunur.
- İlk sürümde gizli sekmede sevkiyat yapılmaz. Dönüşte kaçırılan işlemler birikmez. Oyuncunun daha önce kabul ettiği sözleşmeler eski zaman kurallarını izler.

### 4.5 Power Plant | Enerji nereye gitsin?

İlk Power Plant ile bir enerji hattı açılır. Hat tek bir sahip olunan binaya bağlanır. Cursor ve Power Plant kendisi hariç. Atama ücretsizdir, değişim sonrası 60 gerçek saniye beklenir. Kaynak yetmezse ceza yok.

- **Üretim modu:** Seçili binanın donut üretimine +%8. Listede gerçek ek donut/sn gösterilir.
- **İşleme modu:** Hat Factory'ye bağlanır. İşler %25 daha hızlı ilerler. Donut bonusu aynı anda verilmez. Örneğin 120 saniyelik Alloy işi 96 üretim saniyesine iner. Precision Roller ile 108 / 1,25 = 86,4 saniye.
- Hedef değiştirmeden önce geçen zaman eski hızla işlenir. Kalan iş yeni hızla devam eder. Geçmişe bonus yazılmaz. Oyuncu Factory'yi seçince hangi işin ne kadar erken biteceğini görür.
- Sürekli en pahalı binayı seçmek baskın kalırsa ilk denge kolu işleme modu ve sipariş değeri. Sırf seçim yaratmak için zorunlu enerji tüketimi eklenmez.

### 4.6 Portal | Hazırlığı ödüllendiren süreli sipariş

İlk Portal ile oyuncunun başlattığı **Festival Order** açılır. Rastgele beliren, kaçarsa kaybolan pencere yok. İlk prototipte tek etkinlik ve iki rota yeterli.

1. **Hazırlık:** Etkinlik arzu edilen zamanda başlatılır. İki rotanın bedeli, ödülü ve tahmini hazırlık süresi önceden görünür. İlgili kaynakların üretim yolu veya yeterli stok yoksa eksikler listelenir. Geri sayım başlamaz.
2. **Rota seçimi:** Bakery rotası 1 Cream ve 2 honey teslimi, ardından bir özel tarif kullanımı ister. Industry rotası 1 Alloy teslimi, ardından Factory'de yeni bir işin başlatılıp bitirilmesini ister. Her rotada en az bir iş etkinlik içinde yapılır. Başlatmadan önce etkin tarifin kalan süresi, seçilebilir tarifin tam bedeli veya yeni işin girdi ve kapasite koşulu ayrıca gösterilir.
3. **Uygulama:** 10 aktif dakika. Sevkiyat için Logistic Center şart değil. İlk teslimat etkinlik emanetine alınır. Otomasyon teslimat yapmaz. Yalnız etkinlik kimliğiyle eşleşen, teslimattan sonraki işlemler ilerletir. Tarif ve Factory işinin kendi çıktısı oyuncuda kalır.
4. **Sonuç:** Başarıda emanet tüketilir ve bir sonraki özel tarif için tek kullanımlık +60 sn kazanılır. İlk tamamlama ayrıca kalıcı profil rozeti açar. Uzatma birikmez, doluyken yeni etkinlik başlatılamaz. İptal veya süre aşımında emanet benzersiz teslimat kaydıyla bir kez iade edilir. Kapasite doluysa kalan miktar alınmayı bekler. Kullanılmış normal tarif veya Factory işi geri alınmaz.
5. **Tekrar:** Başarıdan sonra 30 aktif dakika bekleme. Başarısızlıkta ceza yok. Gizli sekmede etkinlik sayacı durur. Önceden başlatılmış Factory işi çevrimdışında biterse tamamlanma kaydı korunur. Dönüşte bir kez değerlendirilir.

Portal ödülü yeni bir büyüyen üretim çarpanı oluşturmaz. Nature, Neural Network Bakery ve Capital Crest normal üretimlerine devam eder, enerji ve Honey Rush hedefi olabilirler. Yeni panelleri bu kapsamda zorunlu tutma.

### Örnek orta oyun oturumu

Oyuncuda 2 milk, 6 Copper ve 2 Iron var. Cream için sütü harcarsa, ayırdığı 2 milk isteyen sözleşmeye yeni süt gelene kadar giremeyecek. Alloy seçerse sütü koruyacak fakat Precision Roller için ayrıca 4 Copper bekleyecek. Kartlar bu iki sonucu sipariş öncesinde gösterir.

Oyuncu sözleşmeyi kabul eder, Factory'ye Alloy işi verir. Başka cevher harcaması yoksa 1 Mine iki dakikada 10 cevher üretir. Dağılım rastgele olduğu için “4 Copper kesin hazır” denmez. Oyuncu isterse eksik bakırı mevcut marketten işlem hakkı kullanarak alır. İlk ekipman kurulduğunda sıradaki 90 saniyelik Cream işinin 81 saniye süreceği görünür. Böylece üç panelin ortak sonucu, bir sonraki eylemde gözle görülür.

## 5. Arayüz ve oyuncu rehberliği

Mevcut Farm panelinin koyu zemini, ince çizgileri, açık metni ve sınırlı vurgu renkleri kullanılır. Büyük resimli tanıtım penceresi yerine mevcut panel içinde eylem gösterilir. Mağazada bina satırı satın almaya devam eder. Detay düğmesi paneli açar. İki eylem aynı tıklamayla gerçekleşmez.

**Örnek kart** — Yukarıdaki ilk Farm örneği. Oyuncu 1 Dough seçmiş durumda.

```text
Recipe Book     Recipes  |  Specials                     Pin goal

Egg Glaze                                      Ready
Egg                 2 / 1       After craft      1
Dough               3 / 1       After craft      2       Change

Farm                7.00/s      With glaze       8.05/s
Duration            02:00       Extra at current rate    +126
Egg sale value      64          Offline efficiency       25%

[ View Farm ]                         [ Bake & activate ]
```

- **Tek sabitlenmiş hedef:** Ekranın mevcut durum alanında tek satır. Örneğin “Alloy · Iron 1/2 · Open Mine”. Tıklama doğrudan ilgili sekmeye gider. Geri dönüş tarif seçimini korur. Sabitleme ve kaldırma ücretsiz.
- **Eksik, hazır, etkin, tamamlandı:** Durumu metin ve simge taşır. Renk tek başına anlam taşımaz. Dolu depo, kilitli bina, eksik hayvan ve bekleme süresi farklı açıklanır. Kesirli stokta “0,9 / 1” görünür, 1'e yuvarlanmaz.
- **Tek bildirim:** Çevrimdışı dönüşte üretilen ürünler, biten işler ve bekleyen ödül mevcut dönüş ekranında özetlenir. Her işlem için ayrı pencere açılmaz. Donut kazancı sıfırsa da tamamlanan işler görünür.
- **Beklentiyi doğru yönet:** Oyuncu bonusu satın almadan önce etkilenen üretim türünü, süresini ve Prestige'de kalıp kalmadığını görür. Tarif maliyeti için başka paneldeki stok daima aynı kaynaktan okunur.
- **Erişilebilirlik:** Klavye ile seçim ve onay, Escape ile kapatma, önceki kontrole odak dönüşü, azaltılmış hareket. Bilgi yalnız hover ile saklanmaz. Yeni çizimler gerekirse önce önizleme ve kullanıcı onayı alınır.

## 6. Ekonomi, zaman ve Prestige

### Bonus hesabı

`calculateProductionBreakdown` tek hesap noktası kalır. İlgili binanın mevcut yükseltme ve kalıcı tariflerden sonraki yerel hızına şu katsayı uygulanır.

```text
bağlantı katsayısı = 1 + süreli tarif oranı + üretim hattı oranı
yeni yerel hız = mevcut yerel hız × bağlantı katsayısı
```

Aynı Factory üzerinde Cream Batch ve enerji bir aradaysa katsayı 1,28. Birbirleriyle çarpılmazlar. Global upgrade, Prestige, Mastery ve görev çarpanı mevcut sıralarıyla birer kez uygulanır. Cursor sabit katkısı korunur. Tıklama, satış fiyatı, hayvan ürünü, cevher miktarı ve sözleşme ödülü için yeni doğrudan çarpan yok. Mevcut üretime bağlı dolaylı etkiler ayrıca test edilir.

**Katkı sayacı:** Her zaman diliminde sadece tariften gelen farkı, aynı anda geçerli diğer bonuslarla ve o dilimin ekonomik süresiyle hesapla. Enerji payını tarife yazma. Bonusun bitişinde ödeme yapma. Tahmin ile gerçek getiriyi ayrı etiketle.

### Üç farklı süreyi karıştırma

| Süre | Kullananlar | Uygulama |
|---|---|---|
| Üretim süresi | Hayvan ürünleri, Baker, Mine, Factory işi | Mevcut `economicSeconds`. Temel çevrimdışı verim %25, varsa mevcut OFFLINE etkisi ve 12 saat sınırı geçerli. |
| Gerçek geçen süre | Özel tarif, enerji değişim beklemesi | Mevcut oyun saatini kullan. Çevrimdışında da tükenir. Saat geri giderse kazanım üretilmez. |
| Aktif oyun süresi | Otomatik sevkiyat, Portal süresi ve tekrar beklemesi | Yalnız görünür, aktif ve kayıt sahibi oturum. Sekme gizlenince durur. Debug hızından bağımsızdır. |

Bir tarifin 30 sn'si kalmışken 120 sn çevrimdışı kalınırsa temel verimde yalnız 7,5 üretim saniyesi bonuslu, 22,5 saniyesi normaldir. İşleme hattı ve ekipman yokken 600 sn çevrimdışı süre 150 üretim saniyesi eder. Kuyrukta önce Cream, sonra Alloy varsa Cream tamamlanır, Alloy için 60 sn iş kalır.

### Prestige sözleşmesi

| Kalır | Sıfırlanır |
|---|---|
| Mevcut kalıcı tarif ilerlemesi, Farm Mastery, mevcut kozmetikler, üretilmiş ekipmanlar ve Portal rozeti | Ham ve işlenmiş stok, aktif tarif, Factory işleri, hat ataması, bekleyen Portal uzatması, etkinlik ve emaneti |
| Otomasyon kuralı taslağı ve stok tercihleri | Etkin otomasyon izni. Yeni turda Logistic Center alınsa bile oyuncu yeniden açar. |

Prestige öncesi kayıp ekranı gerçek adetleri listeler. Örneğin “2 Alloy, 1 queued job, 1 event deposit will be lost.” Devam eden etkinlik ve bekleyen iade varsa açık uyarı gerekir. Yeni tura ham ürün aktarma yolu oluşmaz. Tam oyun sıfırlaması kalıcı ekipman ve rozetleri de siler. Prestige iptalinde hiçbir kayıt değişmez.

## 7. Teknik uygulama haritası

| Mevcut yer | Yapılacak iş |
|---|---|
| `game-content.js` | Tarif, iş, ekipman ve etkinlik tanımlarını değişmeyen kimliklerle ekle. Mevcut upgrade dizilerini yeniden sıralama. Her oyun örneği kendi durumunu alır. |
| `script.js` içindeki `getRecipeCraftPlan`, `craftDonut` | Mevcut doğrula, sonra uygula düzenini izle. Specials için ayrı maliyet ve süre kuralı kullan. Mevcut tarif doğrulamasına egg veya cevheri zorla ekleme. |
| `tickFarm`, `getEffectiveStorageCap`, `sellGoods`, `acceptContract` | Kaynak doğrulama, miktarlı satış ve sözleşme kabulünü mevcut sahiplerinde tut. Otomasyon ayrı fiyat, ödül ya da XP hesabı yazmaz. |
| `settleBeforeMutation`, `settleTime`, `calculateProductionBreakdown` | Tarif bitişi, iş tamamlanması ve etkinlik sınırlarında geçen süreyi böl. Görsel yenileme ekonomik sonuç üretmez. |
| `saveGame`, kayıt doğrulama ve yükleme, `resetRunStateForPrestige`, `performPrestige` | Kalıcı ve tur içi alanları ayrı doğrula. Önceki sürüm kaydı, yedek, Prestige ve sıfırlamayı birlikte test et. |
| `index.html`, `styles.css`, mevcut panel açma ve kapama akışı | Önce Recipe Book sekmesi ve tek sabit hedef. İlgili bina açıldıkça aynı panel düzenini kullan. |

**İşlem kuralı:** Önce geçen zamanı kapat. Kullanıcı eylemi anında koşulları yeniden oku. Aynı kaynağa ait talepleri topla. Bütün miktarlar, hedef, kapasite, bakiye, kilit ve tek kullanımlık kimlik doğrulanmadan hiçbir alanı değiştirme. Başarılı tek işlemden sonra üretim önbelleğini geçersiz kıl, kaydı iste ve ilgili görünümü güncelle. İkinci tıklama aynı siparişi tekrar tüketemez. Simülasyon içinden yeniden `settleTime` başlatma.

- **Tek stok:** `farmState.storage`, `ingredients[type].count`, `ores[type].count` korunur. Yeni depoda yalnız Cream ve Alloy bulunur. Arayüzdeki “ayrılan” miktar ikinci bir sahiplik kaydı değildir.
- **Çakışma sırası:** Zaman sınırına kadar önce eski hızla üretim, ardından süresi biten etkiler ve tamamlanan işler işlenir. Tam son anda biten uygun etkinlik işi süre aşımından önce sayılır. Otomasyon en son kalan stoku okur. Tarife basıldığı anda stok değişmişse hiçbir malzeme düşmeden önizleme yenilenir.
- **Kayıt geçişi:** Mevcut doğrulayıcı yalnız 0 ve güncel şemayı kabul ediyor. Şema 2'ye geçişte 0, 1 ve sürümsüz kayıt yollarını açıkça koru. Eski kayıt önce kendi kurallarıyla doğrulanır, yeni alanlar boş eklenir. Geçerli yeni kayıt okunmadan yedek ezilmez. Yeni sürümü okuyamayan eski istemci kayıt yazamaz. Geri dönüş için önce yeni veriyi okuyabilen, özellikleri durdurulmuş sürüm hazırla.
- **Yeni kayıt alanları:** Kalıcıda ekipman kimlikleri, rozet, kural tercihleri. Turda etkin tarif ve bitişi, kazanılan katkı, iş sırası ve kalan iş, ürün stokları, enerji hedefi, sevkiyat izni ve kalan süre, etkinlik kimliği, rota, emanet ve ödül durumu. Açılma şartları, hesaplanmış hızlar ve DOM tekrar kaydedilmez.
- **Hatalı kayıt:** Bilinmeyen ürün kimliği, negatif stok, güvenli tam sayı sınırını aşan yeni adetler, geçersiz hedef, çift ödül ve fazla kuyruk reddedilir. Farm'ın mevcut kesirli stoğu geçerlidir. Otomatik sıfırlama yerine mevcut kurtarma yolu kullanılır. Kayıt yazılamıyorsa kalıcı harcama başarıyla kaydedilmiş gibi gösterilmez.
- **Performans:** Yeni sürekli `setInterval` veya bağımsız animasyon döngüsü yok. Kapalı panelde DOM güncelleme yok. Açık panelde yalnız değişen metin, durum ve saniye güncellenir. Uzun ayrılıklarda her saniyeyi döngüyle oynatma. Sınır başına işlem yap. Yerel testlerde rastgelelik ve başlangıç kaydı sabitlenir.

## 8. Denge ve doğrulama

### Karşılaştırma

Aynı başlangıç, satın alma sırası ve rastgele üretim dizisiyle dört yol çalıştır. Her yol için ilk oyun, ilk Prestige sonrası ve ileri bir kayıt kullan. Sabit 30 farklı rastgele başlangıçta ortanca ve en yavaş %10'u raporla. Yeni içerik kapalıyken önceki sürümle birebir sonuç aranır. Aşağıdakiler hedef, ölçülmüş sonuç değil.

| Yol | Ölçüm | İlk kabul hedefi |
|---|---|---|
| Klasik, özellikler kapalı | Bakiye, üretim, stok, görevler, Prestige zamanı | Aynı girdilerde eski sonuçlar, ek maliyet yok |
| Ara sıra tarif kullanan | İlk uygun tarif, satın alıma etkisi, 15 dk aktif oturum | Tavuk ve Baker hazırken ilk Baker döngüsünden sonra ilk tarifi yapabilmeli. Zorunlu nadir çekiliş yok |
| Yoğun optimizasyon | İlk Factory, ilk Portal, ilk Prestige süresi, sürekli bonus oranı | Eşit koşullarda ilk Prestige süresi %20'den fazla kısalırsa dengelenmeden yayınlama |
| Çevrimdışı | 1 dk, 10 dk, 12 saat ve 24 saat dönüş | Bölünmüş ve tek parça aynı zaman aralığı eşdeğer. 12 saat sonrası yeni ekonomik üretim yok |

İlk Prestige'i çok hızlandırırsa önce özel tarif süresi ve hedef kapsamı, sonra enerji yüzdesi ayarlanır. Temel bina fiyatlarıyla telafi edilmez. Bir rota sürekli seçiliyorsa diğerinin maliyeti, beklemesi ve ödülünün neden zayıf kaldığı incelenir.

### Yayın öncesi kontrol listesi

- [ ] 0,99 egg işlemi başlatmıyor. 1,25 egg'den 1 harcanınca 0,25 kalıyor. Malzeme eksikse diğer stok aynı.
- [ ] Aynı tarif kartına çift tıklama, yeniden yükleme, arka sekme ve iki sekme tek harcama ve tek etki üretiyor.
- [ ] Bonus bitişi, görev çarpanı değişimi, enerji değişimi ve çevrimdışı sınırı aynı uzun zaman diliminde doğru ayrılıyor. Gösterilen üretim, bakiyeye eklenen tutarla uyuşuyor.
- [ ] Factory doluyken ücret almıyor. Kuyruk iptali malzeme çoğaltmıyor. Yeniden yüklemede devam eden iş başa dönmüyor.
- [ ] Ekipman iki kez alınamıyor. Prestige sonrası ilgili bina açılmadan etkisi çalışmıyor. Eski kalıcı tarifler ve Mastery korunuyor.
- [ ] Sevkiyat stok alt sınırını, hedef için ayrılan payı ve iki sözleşme sınırını aşmıyor. XP, trait iadesi ve ikinci ödeme üretmiyor. Cevher piyasasının 10 işlem hakkı değişmiyor.
- [ ] Portal süre aşımı, iptal, teslim anında yenileme, dolu depo iadesi, aynı anda iş bitişi ve Prestige ile çift ödeme veya emanet kaybı yok.
- [ ] Eski kayıt, bozuk ana kayıt ve geçerli yedek, depolama kotası hatası, sekme devri, güncelleme ve geri dönüş testleri geçiyor.
- [ ] Masaüstü Chrome, 1440×900, 4 kat CPU yavaşlatma. Aynı kayıtla 5 tekrar, her biri 30 sn. Boşta, hızlı tıklama + combo + aktif bonus, Farm açık ve yeni panel açık ölçülür. Ortanca JavaScript süresi ve p95 kare süresi eşdeğer eski senaryodan %10 fazla olmamalı. 50 ms üzeri görevler ayrıca incelenir.
- [ ] İlk kez oynayan 5 kişiden en az 4'ü yardım almadan ilk tarifi yapabiliyor, neyin kalıcı olduğunu ve otomasyonun neyi satmayacağını açıklayabiliyor. Sonuç tahmin edilmez, gözlemle kaydedilir.

## 9. Uygulama sırası ve durma koşulları

| Aşama | Teslim | Sonraki aşamaya geçiş koşulu |
|---|---|---|
| A · Referans | Eski kayıt örnekleri, sabit zaman ve rastgelelik ile yerel testler, profil ölçümü, ilk kartın görsel taslağı | Eski ekonomi tekrar üretilebiliyor. Tasarım ve ilk tarif maliyeti değerlendirilmiş. |
| B · İlk tarif | Egg Glaze, Specials, tek hedef, kayıt geçişi, etki dökümü | İlk oyuncu kararı anlaşılır. Çift harcama, kayıt kaybı ve performans gerilemesi yok. Burada bağımsız yayın mümkün. |
| C · Tarif seçimi | Milk Glaze, Honey Rush, sözleşme çakışma uyarıları | Her ürün için satış, sözleşme ve tarif arasında anlamlı seçim var. |
| D · İşleme ve ekipman | Factory, Cream Batch, Alloy, Precision Roller, Cold Storage | Her çıktının tüketicisi var. Kuyruk, kapasite ve Prestige testleri geçti. |
| E · Sevkiyat | Logistic Center, rezerv, işlem özeti, Dispatch Scanner | Oyuncu stoğu yanlışlıkla satılmıyor. İşlem başına ödül döngüsü yok. |
| F · Enerji | Power Plant, iki mod, üretim önizlemesi | Hedef değişimi geçmiş kazancı etkilemiyor. İki modun da yararlı olduğu senaryo var. |
| G · Portal | Tek etkinlik, iki rota, emanet, rozet, süre uzatması | Her iki rota bitirilebiliyor. İadeler ve çevrimdışı dönüş doğru. İlk Prestige dengesi ölçüldü. |

Her aşama kendi kayıt ve regresyon testleriyle tamamlanır. Kaynak çoğaltma, ilerleme kaybı, klasik üretimin değişmesi veya performans sınırının aşılması halinde sonraki aşama bekler. Önce ilgili aşama düzeltilir. Mevcut `tests/` Git dışında. Testlerin kalıcı paylaşımı için uygulama aşamasında depo tercihi ayrıca ele alınır.

### Sonraki oturuma not

- İlk denge değerleri uygulandı. Canlı sürüm ve kayıtlar değiştirilmedi.
- İlk prototipte yanıtlanacak soru: **Oyuncu yumurtayı satmakla kullanmak arasında bilinçli seçim yapabiliyor mu?** Sorun anlaşılmadan daha fazla tarif ekleme.
- En büyük riskler stokların otomasyonla tüketilmesi, kalıcı güçlerin birikmesi ve çevrimdışı döngülerin ağırlaşması. Kapsam küçülecekse önce ikinci otomasyon kuralı, ardından ikinci Portal rotası ertelenebilir. Kayıt güvenliği, önizleme ve performans testleri kalır.
- Her uygulama sonunda buraya tarih, commit, test sonucu, değişen denge değerleri ve sıradaki açık kararı ekle.

## 10. Uygulama günlüğü · 14 Aralık 2026

**1.6.0 çalışma ağacı** — A–G kapsamındaki oynanışın ilk sürümü yerelde. Commit ve push yapılmadı. Eski upgrade dizileri ve kalıcı tarifler korundu. Tanımlar ve işlemler `production-network.js`, sunum `production-panel.js` ve `production-panel.css` içinde. `script.js` zaman, üretim, Farm ve kayıt sınırlarının sahibi olmaya devam ediyor.

- Tek aktif festival olduğu için siparişler yalnız o etkinlik süresince işaretli. Bitiş ve iptalde tüm işaretler temizleniyor. Bekleyen iade temizlenmeden yeni etkinlik başlamıyor.
- Otomatik toplama ve sevkiyat aynı ürünü iki kez tüketmesin diye etkin kuralın ürünleri eski %80 otomatik satışından çıkıyor. Kural durunca eski davranış geri geliyor. Manuel satış, ayrılmış ürüne dokunuyorsa onay istiyor.
- Kayıt şeması 2. Eski 1.5.5 kaydındaki asıl ilerleme, yeni varsayılanlarla ayrıca yedekleniyor. Eski şemayı okuyan istemciye doğrudan geri dönme. Geri dönüş için şema 2'yi koruyan sürüm kullan.
- Yerel Chrome testleri eski kayıt geçişi, ikinci sekme, sıra ve iadeler, efekt süresi, 30 farklı ilk Baker çekilişi, 24 saatlik dönüş, iki festival rotası, sözleşme rezervi, ekipman ve Prestige durumunu kapsıyor. Tekrar çalıştırma komutu README içinde.
- Ara performans kontrolü 1440×900 Chrome, 4 kat CPU yavaşlatma, sürüm başına 5 × 8 sn. Boşta, combo ve hızlı tıklama, ardından Farm açık. Ortanca p95 kare süresi iki sürümde 16,8 ms. Ortanca JavaScript 391 ve 402 ms, 50 ms üzeri kare sayısı 1 ve 2. Bu kısa kontrol §8'deki uzun performans ve oyuncu testlerinin yerine geçmez.
- Açık işler: gerçek oyuncularla anlaşılabilirlik, farklı oyun yollarında ilk Prestige süresi ve uzun oturum ölçümleri. Yeni denge kararı için bu verileri kullan.
