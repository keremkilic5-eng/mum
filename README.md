# Mum dibine ışık vermez

Tarayıcıda o anda çizilen üç boyutlu bir mum. Fareyi ya da parmağını gezdirince rüzgâr çıkar, alev titrer. Sayfayı kaydırdıkça muma yaklaşırsın, sonunda erimiş mumun içine dalarsın.

Site: https://keremkilic5-eng.github.io/mum/

![Altın bir çerçevenin içinde yanan mum](gorsel/kart.jpg)

## Nasıl yapıldı

- WebGL2 ile sıfırdan yazıldı, hazır kütüphane kullanılmadı.
- Alevin omurgası rüzgârla savrulur, ışığı o omurganın çevresinde hacim olarak hesaplanır.
- Erimiş mumun akıntısı Navier-Stokes denklemleriyle, yüzeyi dalga denklemiyle çözülür.
- Çerçeve, yıldız haritası, gezegenler, gökada ve sesler dosyadan gelmez, açılışta kodla üretilir.
- Çözünürlük ekran kartının hızına göre kendini ayarlar.
- `gorsel` klasöründeki fotoğraflar yalnızca WebGL2 olmayan tarayıcılar ve paylaşım kartı içindir.

## Çalıştırmak

Kurulum yok. Dosyaları indirip `index.html` dosyasını tarayıcıda aç.

Yazı tipi: Bona Nova, SIL Open Font License 1.1.
