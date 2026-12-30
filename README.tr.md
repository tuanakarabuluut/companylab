# CompanyLab

Satın alma kurallarını değiştirdiğin, kriz çıkardığın ve sonucu ölçtüğün küçük bir 3D şirket.

**[Canlı demoyu aç](https://tuanakarabuluut.github.io/companylab/)** ya da
[English README](README.md) dosyasını oku.

![CompanyLab, talep üçe katlandığında](docs/companylab-tr.png)

Dört çalışan, satın alma taleplerini onaydan ödemeye kadar yürütür. Her açık dosya bir kâğıttır. Bu
yüzden darboğaz gözle görülür: birinin masasında büyüyen kâğıt yığını.

- **Kurallar:** onay sınırı, bütçe kontrolü, üçlü eşleştirme, yedek tedarikçi
- **Çalışanlar:** her masada bir ile üç kişi, maaşları süreç maliyetine eklenir
- **Krizler:** ana tedarikçi batar, sahte faturalar gelir, talep üçe katlanır, yönetici izne
  çıkar
- **Süreç haritası:** olay kayıtlarından çıkarılır, adım adım bekleme süresini gösterir
- **Karar kaydı:** kimin neye neden karar verdiği ve hangi kuralın çiğnendiği
- **Deney:** senin kuralların ile standart kurallar, eşleştirilmiş 40 simülasyonda
- **Kural arama:** 48 kural seti, süre ve toplam maliyete göre karşılaştırılır
- **Kendi verin:** aynı analiz bir CSV olay kaydında, tamamen tarayıcının içinde çalışır

## Çalıştırma

```bash
npm install
npm run dev      # geliştirme sunucusu
npm run check    # tipler, lint, biçim ve testler
npm run build    # dist/ klasörüne yayın sürümü
```

Node 22 veya üstü gerekir. TypeScript, React ve three.js kullanır.

## Kodu okumaya nereden başlamalı?

1. `src/simulation/types.ts`: Projenin sözlüğü. Dosya, masa, kural ve kriz burada tanımlı.
2. `src/simulation/config.ts`: Şirketin bütün varsayımları.
3. `src/simulation/simulation.ts`: Motor. Önce `advanceTo` ve `handle`, sonra bir dosyanın yolu:
   `openRequest`, `finishApproval`, `placeOrder`, `finishReceipt`, `settleInvoice`.
4. `src/analysis/conformance.ts`: Kural ihlallerini yalnızca olay kaydından bulur.
5. `src/analysis/experiment.ts`: İki kural setini karşılaştırır ve hata payını hesaplar.
6. `src/analysis/policySearch.ts`: 48 kural setini dener, hızlı ve ucuz olanları ayırır.
7. `src/analysis/eventLog.ts`: Yüklenen CSV'yi olay kaydına çevirir.
8. `tests/`: Hangi davranışın garanti edildiğini gösterir.

## Tasarım kararları

**Sabit zaman adımı yerine olaylar.** Saat bir olaydan diğerine atlar. 60 iş günü birkaç milisaniyede
biter ve sonuç ekranın kare hızına bağlı olmaz.

**Rastgele değerlerin adresi var.** `SAT-0042` dosyasının tutarı, tedarikçisi ve teslim süresi her
kural setinde aynıdır. Aynı tohumla çalışan iki simülasyonun farkı yalnızca kurallardan gelir.

**Simülasyon kendi hatasını işaretlemez.** İhlaller, bir ERP sisteminden alınmış kayıtta olacağı gibi
yalnızca olay kaydından bulunur.

**Arama ve deney farklı gelecekler kullanır.** 48 seçeneğin en iyisi, seçildiği geleceklerde olduğundan
iyi görünür. Kuralı uygulayıp deneyi çalıştırmak onu yeni geleceklerde sınar.

**İnsan kararı bir arayüzün arkasında.** `simulation/judgement.ts` değiştirilerek motora dokunmadan
başka bir karar verici takılabilir.

## Sınırlar

- Şirket ve sayılar `simulation/config.ts` içindeki varsayımlardır. Gerçek bir şirket için tahmin
  değildir.
- Her masada en çok üç kişi vardır, hepsi eşit hızdadır ve ilk gelen dosya önce işlenir. Yalnızca çalışma saatleri simüle edilir.
- Tedarikçiler arasında fiyat farkı yoktur.
