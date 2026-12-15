# Simulator Crane Link-Belt RTC-80160 Series II

Simulator 3D **rough terrain crane Link-Belt RTC-80160 Series II (145 t)** di proyek pabrik. Kapasitasnya memakai **load chart resmi Link-Belt** (Technical Data 5825, tabel 85% metrik) yang dibaca langsung dari PDF ke `src/sim/charts.json`.

Live: https://ramantyads.github.io/Crane-Simulator/

Bagian dari seri simulator Traknus: [forklift](https://ramantyads.github.io/Forklif-Simulator/) → crane → [genset](https://ramantyads.github.io/Genset-Simulator/) → [traktor](https://ramantyads.github.io/Tractor-Simulator/).

## Yang disimulasikan
- **Carrier 6x6** dengan empat mode setir (depan, belakang, semua roda, crab), gigi tinggi 25 km/j dan rendah, serta aturan jalan (beam masuk, boom pendek, pick & carry hanya merayap).
- **Outrigger** penuh/setengah/masuk dengan jack per kaki dan auto-level. Tekanan pontoon dihitung dari momen crane dan dibandingkan dengan daya dukung tanah (kerikil padat, urug lunak, lantai beton). Pontoon bisa **amblas**, crane jadi miring, dan chart tidak berlaku lagi di atas 1%. Ada pilihan matras.
- **Boom pin & latch 6 seksi** (12,9–59,5 m), hanya boleh bekerja di panjang terkunci pin. Tidak bisa di-telescope saat membawa beban. Boom melendut menurut beban.
- **Fly jib** 9,4 / 16,8 m dengan offset 2°, 15°, 30°, 45° (hanya di boom penuh 59,5 m).
- **Counterweight** 15,9 t / 26,7 t / lepas (sistem hidraulik).
- **Winch dan reeving**: enam pilihan hook block, 1–15 jalur tali, beban izin tali 9.809 kg per jalur, tarikan winch 115 kN, kecepatan hook = kecepatan tali dibagi jumlah jalur. Hook ikut tertarik saat boom di-telescope keluar, dan ada **anti two-block**.
- **RCL**: kapasitas dari chart (radius di antara baris memakai baris yang lebih besar), juga dibatasi tali dan hook block. Beban dibaca dari tegangan tali, jadi gerakan kasar ikut terbaca. Di 100% fungsi yang menambah momen (boom turun, telescope keluar, hoist naik) dikunci. Ada bypass darurat.
- **Stabilitas**: momen semua massa terhadap tepi poligon tumpuan. Model dikalibrasi supaya chart ≈ 85% beban guling di daerah stabilitas. Di radius dekat batasnya **struktur**, dan kelebihan beban membuat **boom patah**. Di radius jauh crane bisa **terguling**.
- **Beban berayun** sebagai pendulum pada tali: swing kasar membuat beban berayun keluar, ada tarikan samping saat angkat, angin, tag line, tabrakan dengan gedung, dan pendaratan keras.
- **Rigging** pilihan pemain: sling 2/4 kaki dan spreader bar. Sudut, tegangan per kaki dibanding WLL, dan kemiringan beban dihitung. Rigging yang salah bisa gagal.
- **Bahaya**: jaringan SUTM 20 kV (jarak aman 3,05 m), galian, tanah lunak, kolom dan rangka gedung.

## Beban
Genset Traknus 2250 kVA 14,8 t (model dari Genset Simulator), trafo 45 t, chiller 9,2 t (atap annex 8 m), pelat precast 12 t (mezzanine), bundel balok WF 7,4 t, tangki 60 t, dan **trafo daya 150/20 kV 80 MVA 100 t**. Trafo ini adalah beban maksimal: dengan hook block 7 sheave dan spreader berat 4 m totalnya ±104 t, atau 97,8% chart di radius 3,5 m, jadi hanya bisa dilakukan dari titik lift plan. Seluruh lokasi berupa tanah keras (stabilisasi/beton), jadi pontoon tidak amblas.

## Misi Konvoi Jakarta · Flyover Latumenten
Buka dengan `?misi=kota` atau pilih di layar pembuka: https://ramantyads.github.io/Crane-Simulator/?misi=kota

- **Zoomlion ZAT40000H dikawal** Patwal, mobil pilot, mobil belakang, dan dua truk counterweight. Rutenya jalan asli Jakarta Barat dari OpenStreetMap: Jl. Pangeran Tubagus Angke → Jl. Jembatan Dua Timur → Jl. Prof. Dr. Latumeten, ±3,3 km. Pemain menyetir sendiri. Aturannya: maksimal 25 km/jam, jaga jarak dengan mobil pilot, tetap di lajur, jangan masuk busway TransJakarta. Ada radio pengawal di tiap tikungan, kolong tol/flyover, dan JPO.
- **Kota**: ±19 ribu bangunan dari jejak OSM (tinggi dari `building:levels`, kalau tidak ada diperkirakan dari luas), jalan dengan marka dan kerb, Tol Cawang–Pluit dan flyover di atas pier, JPO, rel KRL Duri–Tangerang dengan tiang LAA dan Stasiun Grogol. Ada juga mobil parkir, angkot, motor, gerobak, lampu jalan, dan pohon di kerb.
- **Hook dikunci** (ditarik rapat ke kepala boom dan dilashing) selama perjalanan supaya tidak berayun (tombol G, atau tab Setup). Hook harus dilepas dulu sebelum bekerja.
- **Di lokasi**: crane berhenti di kotak lift plan dekat perlintasan, lalu pasang outrigger penuh. Counterweight 360 t hanya bisa dipasang dari truk pengawal.
- **Girder**: empat girder PCU 30 m dipasang dari trailer di Jl. Dr. Makaliwe I ke bentang di atas rel. KRL lewat bergantian di dua jalur dan palang pintu turun. Beban atau tali yang menggantung di bawah 6,6 m di atas rel saat kereta lewat berarti kecelakaan.
- **Bantuan rigger**: panah kuning menunjukkan girder yang harus diangkat, lalu posisi tujuannya. Turunkan hook di sekitar girder (±5 m) dan rigger memasang sling otomatis. Di dekat posisinya (±2,5 m) rigger menuntun girder dengan tag line, jadi tinggal diturunkan.
- **Lampu**: sein berkedip saat setir dibelokkan, lampu rem saat direm, lampu mundur di gigi R.
- **Skor**: dikurangi untuk tabrakan, ngebut, keluar lajur, masuk busway, terlalu dekat dengan pilot, dan lockout RCL. Skor ditampilkan sebagai bintang 1–3.
- **Catatan realisme**:
  - Aslinya girder Latumenten dipasang malam hari (22.00–04.00), dan crane 4 000 t tidak akan dipakai untuk girder flyover dalam kota.
  - Panjang bentang, berat girder (±64 t), dan tinggi pier adalah PERKIRAAN.
  - Kapasitas memakai chart perkiraan Zoomlion yang sama dengan proyek pabrik.

## Misi Kilang · reaktor 3 000 t
Buka dengan `?misi=kilang` atau pilih di layar pembuka: https://ramantyads.github.io/Crane-Simulator/?misi=kilang

SANY SCC45000A boom ganda menjalani satu hari *critical lift* penuh di plot kilang: memberdirikan reaktor hydrocracker R-101 3 000 t lalu menaruhnya di pondasi.

- **Lift plan**: sebelum kerja, pemain menyusun rencana: matras, titik berdiri crane (A, B, atau C), ballast superlift, dan jam mulai angkat. Ada sketsa tampak atas dengan radius ambil dan radius set. Editor menghitung lima cek dari model stabilitas dan chart yang dipakai crane:
  - tekanan tanah;
  - kapasitas di radius terjauh (batas 85%);
  - jendela tray superlift di titik ambil dan titik set;
  - jadwal persiapan;
  - angin di jendela angkat.

  Cek merah boleh tetap ditandatangani dengan pengurangan 100 poin per cek. Akibatnya tetap terjadi di lapangan. Ballast atau jam angkat yang berbeda dari rencana juga dicatat dan mengurangi poin.
- **Matras**: tanah urug hanya kuat 300 kPa. Pilih tanpa matras, kayu 1 lapis, baja 1 lapis, atau baja 2 lapis bersilang. Panel menunjukkan tekanan yang diterima tanah. Saat angkat penuh ujung track menekan ±1 600 kPa. Matras yang kurang membuat crawler amblas, crane miring lebih dari 2,5%, lalu pekerjaan dihentikan.
- **Rakit boom**: kru merakit boom ganda 96 m seksi demi seksi di atas cribbing (bisa dilewati, jam ikut maju). Lalu pemain menaikkan boom dari rebah ke 70°. Boom tidak boleh dinaikkan saat angin di atas 9 m/s.
- **Jam dan angin**: misi mulai jam 07.00. Prakiraan angin menunjukkan angin laut naik di atas batas lift plan (9,8 m/s) sekitar jam 10.30–14.00. Ada tombol "Tunggu angin reda". Angin di atas 12,3 m/s saat reaktor menggantung berarti beban lepas kendali.
- **Superlift**: muat ballast tray sesuai lift plan. Tray duduk di blok dan baru memberi kapasitas penuh setelah digantung (K). Tray hanya bisa digantung setelah sling menegang (±1 500 t di hook). Ballast 3 000 t terlalu berat: tray tidak akan bisa digantung sebelum RCL membatasi beban.
- **Tandem upending**: crane tailing 2 000 t (AI, kecepatan terbatas) memegang kaki reaktor. Menjelang tegak kaki bergerak makin cepat, jadi hoist harus pelan (C = mode presisi, tuas ¼). Tali tailing lebih dari 3° memicu peringatan, dan lebih dari 7° berarti gagal. Setelah tegak, tunggu tailing frame dilepas sebelum mengangkat penuh.
- **Set di pondasi**: sling dikendurkan sampai beban hook ±2 000 t, lalu tray diturunkan ke blok, baru sling dilepas. Kalau beban habis dengan tray masih menggantung, crane terjungkal ke belakang (ada alarm stabilitas mundur).
- **Catatan realisme**: daya dukung tanah, matras, prakiraan angin, crane tailing, dan kapasitas semuanya PERKIRAAN untuk permainan. SANY tidak menerbitkan load chart model ini.

## Jakarta Pusat · bebas jalan
Buka dengan `?misi=pusat` atau pilih di layar pembuka: https://ramantyads.github.io/Crane-Simulator/?misi=pusat

Zoomlion ZAT40000H bebas berkeliling Jakarta Pusat. Peta dari OpenStreetMap: Bundaran HI, Thamrin, Sudirman, Semanggi, Gatot Subroto, dan Kuningan, dengan ±31 ribu gedung (menara tinggi berdinding kaca) dan viaduk LRT. Lalu lintas berjalan di lajur kiri, berhenti di lampu merah, dan berhenti kalau crane menghalangi. Di kanan bawah ada papan order dengan peta mini dan garis GPS.

Lima proyek di jalan asli:
1. Chiller 14 t ke atap gedung 47 m (Jl. MH Thamrin).
2. Merakit tower crane berurutan: 3 mast, unit slewing, jib (BDNI Center, Jl. KH Mas Mansyur).
3. JPO dua bentang melintasi Jl. Jend. Sudirman.
4. Girder baja di atas Jl. Prof. Dr. Satrio.
5. Evakuasi kontainer terguling di Jl. Gatot Subroto. Kontainer tegak sendiri saat terangkat.

Counterweight hanya tersedia di lokasi proyek. Setiap proyek selesai memberi bayaran dan bintang. Nilai bintang dikurangi oleh tabrakan, aba-aba signalman yang diabaikan, dan waktu. Kas dan bintang tersimpan di browser.

Berat dan ukuran beban adalah PERKIRAAN untuk permainan. Peta diolah dengan `node scripts/prep-pusat.mjs osm-pusat.json`. Inputnya ekspor Overpass `out geom tags`: highway, building, railway, landuse, leisure, air, dan sinyal lalu lintas, bbox -6.229,106.804,-6.178,106.833.

## Ujian SIO operator · latihan
Buka dengan `?misi=sio` atau pilih di layar pembuka. Ujian tiga bagian seperti ujian operator crane, dengan nilai lulus 70:
1. **P2H** (bobot 30%): keliling unit dan baca kondisi 10 titik (ban, hidrolik, tali kawat, safety latch, outrigger, RCL, anti two-block, lampu, APAR, oli). Kerusakannya acak dan selalu ada minimal satu yang kritis. Tandai Baik atau Rusak, lalu putuskan apakah unit laik dioperasikan.
2. **Teori K3** (bobot 30%): 12 soal pilihan ganda (aba-aba tangan, radius, RCL, anti two-block, jarak aman SUTM, outrigger, matras, tag line, angin, side loading), masing-masing dengan penjelasan.
3. **Praktik** (bobot 40%): beban uji beton 6 t dari pad A, lewat dua gerbang (di antara tiang, di bawah palang 5 m), diletakkan di kotak B. Penilaian memperhitungkan gerbang yang meleset, tabrakan, lockout, ayunan beban, dan waktu.

Hasil akhirnya berupa sertifikat latihan (gambar PNG). Ini **latihan di simulator, bukan SIO resmi**. SIO asli diterbitkan Kemnaker setelah pelatihan dan uji oleh lembaga yang ditunjuk, sesuai Permenaker No. 8 Tahun 2020 tentang K3 Pesawat Angkat dan Pesawat Angkut.

## Kru angkat, kabin, cuaca
- **Signalman:** berompi oranye, memberi aba-aba tangan standar (naik, turun, swing, boom naik/turun, stop, stop darurat). Aba-aba juga tertulis di layar.
- **Rigger:** dua orang memegang tag line saat beban terbang.
- **Kabin Zoomlion:** layar RCL hidup dan joystick ikut bergerak. Panel besar diganti bar ringkas.
- **Matras outrigger:** pelat baja di atas balok kayu muncul di bawah tiap pad saat outrigger dibentangkan.
- **Cuaca (tab Tampilan):** cerah, hujan, atau berangin. Berangin berarti angin 9 m/s berembus.

## Kontrol
- **Mode crane**: A/D swing, W/S boom, E/Q telescope, R/F hoist (Shift = cepat), Spasi rem swing, L swing lock, Z/X tag line.
- **Mode jalan**: W/S gas/rem, A/D setir, Q/E maju/mundur, 1–4 mode setir, H gigi, P rem parkir.
- **Umum**: Tab ganti mode, I mesin, V kamera, mouse untuk memutar dan zoom kamera.
- **Gamepad**: dua stik seperti kabin crane. **HP**: dua joystick virtual.
- **Umum (lanjutan)**: G kunci / lepas hook (lashing di kepala boom), C mode presisi (tuas crane ¼), K tray superlift (Misi Kilang).
- **Grafis**: mode ringan secara default (resolusi 1×, tanpa ambient occlusion, model tetap detail). Mode penuh ada di tab Tampilan.

## Sumber
- Link-Belt RTC-80160 Series II Technical Data 5825: load chart, boom, fly, winch, mesin Cummins QSL, outrigger, carrier. Ada juga halaman produk Traknus.
- Ukuran yang tidak tercantum (posisi pin boom, pembagian massa) diperkirakan dan dikalibrasi terhadap chart (lihat `src/sim/crane.test.ts`).
- Suara: rekaman diesel dan pompa hidrolik dari Wikimedia Commons (lihat panel Tombol), plus sintesis.

- Misi kota: data peta © kontributor OpenStreetMap (ODbL), diambil lewat Overpass API lalu diolah `scripts/prep-city.mjs` menjadi `public/city/`. Proyek Flyover Latumenten dari Berita Jakarta (20 Mei dan 30 Juli 2026): panjang sisi ±420–435 m, lebar 11 m, girder beton pracetak (PCU), pemasangan malam hari, target selesai 15 Desember 2026.

## Pengembangan
```bash
npm install
npm run dev
npm test
# peta kota (input: ekspor Overpass `out geom tags` area Grogol/Jelambar)
node scripts/prep-city.mjs osm-latumenten.json
```
