<div dir="rtl">

# نماء (Namaa) — المواد المخثّرة الحيوية والري الذكي من أجل تعدين وزراعة مستدامين
### *Bio-flocculants and Smart Irrigation for Sustainable Mining and Agriculture* — `SYS // NAMAA-01`

**المنصة الحيّة:** https://fajralanazi.github.io/Namaa/
تعمل على الآيفون والآيباد والحاسب، و**دون إنترنت بالكامل** بعد أول تحميل، لأن المكوّنات الثلاثة تعمل محلياً:
- **Service Worker:** يخزّن كل ملفات المنصة على الجهاز.
- **SQLite عبر WebAssembly:** قاعدة البيانات تعمل داخل المتصفح.
- **نماذج ذكاء اصطناعي مشفّرة:** تُنفَّذ داخل المتصفح دون أي خادم.

---

## 1. وصف النظام
يستهلك تعدين الفوسفات في المملكة نحو **1.5 م³ من الماء لكل طن خام**، أي قرابة **4.5 مليون م³ سنوياً** لإنتاج 3 ملايين طن، من احتياطي يقدَّر بـ **2.7 مليار طن** (منطقة الحدود الشمالية ≈ **7%** من الاحتياطي العالمي).

المخثّر الكيميائي التقليدي **MF5250** (بولي أكريلاميد):
- جرعته **60 غ/طن جاف**، ويسترجع **83%** من الماء.
- يرفع الصوديوم في الماء المسترجَع من **36.78** إلى **362.26 ملغم/لتر** (≈ عشرة أضعاف).
- غير قابل للتحلل الحيوي (0%)، ويحمل خطر مونومرات الأكريلاميد.

يستبدله النظام بمخثّر حيوي من مخاط بذور الكتان (*Linum usitatissimum*):

| المادة | الجرعة (غ/طن جاف) | استرجاع الماء | الصوديوم (ملغم/لتر) | التحلل الحيوي |
|---|---|---|---|---|
| ماء خام (خط الأساس) | — | — | 36.78 | — |
| **F1** غير منقّى (تجميد −50°م لثلاثة أيام، طحن 20 µm) | 200 – 900 | 78 – 84% | ≈ 35.00 | 100% |
| **F2** منقّى (ترسيب بإيثانول 95% لمدة ساعة) | 800 – 900 | 78% | ≈ 36.00 | 100% |
| MF5250 (بولي أكريلاميد) | 60 | 83% | 362.26 | 0% |

**تركيب البذور:** 50.7% كربوهيدرات، و20.3% زيوت، و17.2% بروتينات.
**الاستخلاص:** نقع بنسبة 1:10 عند 70°م لمدة 60 دقيقة، ثم طرد مركزي 4800 دورة/دقيقة.

### المحرّكان الذكيان في حلقة مغلقة
1. **المحرّك 1 — تشخيص جودة الماء والتوجيه الآلي (LightGBM + قناة قواعد حتمية):**
   - يقرأ: الصوديوم، والكالسيوم، والمغنيسيوم، والموصلية، والأس الهيدروجيني، والعكارة، والأملاح الذائبة الكلية، وSAR.
   - يقارنها بمعايير **وزارة البيئة والمياه والزراعة (MEWA)** و**FAO-29**.
   - النتيجة واحدة من ثلاث:
     - **ري زراعي:** يفتح صمام V-201 إلى الخزان النظيف.
     - **إعادة استخدام تعديني:** يفتح صمام V-202 إلى خزان ماء العمليات.
     - **إعادة تدوير:** يفتح صمام V-203 ويُعيد الماء إلى خزان المعالجة، مع إعادة حساب جرعة F1/F2.
2. **المحرّك 2 — الري الدقيق الواعي بالمناخ (شبكة عصبية MLP + موازنة FAO-56):**
   - المدخلات: ET₀ (معادلة Penman-Monteith)، ورطوبة التربة، ومؤشر الغطاء النباتي NDVI.
   - المخرجات: **الحجم الدقيق باللتر والمتر المكعب وجدول التشغيل** لكل قطعة.
   - **الأولوية المطلقة للقطعة 1 (الكتان)**، لأنها مصدر بذور المخثّر الحيوي.

### واجهة التشغيل (SCADA)
- **نظام التصميم:** IBM Carbon (الثيم الداكن Gray 100) ومعيار ISA-101 للواجهات عالية الأداء.
- **الألوان:** رمادي محايد في التشغيل الطبيعي، والأزرق `#4589FF` لمستوى السائل فقط، والأصفر `#F1C21B` والأحمر `#FA4D56` للإنذارات فقط.
- **الشكل والخطوط:** زوايا حادة دون ظلال، وخطوط IBM Plex (Sans Arabic، وSans، وMono بأرقام ثابتة العرض).
- **اللغة:** تبديل فوري بين **عربي | EN** مع تغيير اتجاه الصفحة تلقائياً.

**التبويبات التشغيلية السبعة:**
1. غرفة التحكم · P&ID
2. بوابة المطابقة
3. الري الدقيق
4. ضخ البيانات الحية
5. محاكاة الأتمتة
6. الهاردوير والحساسات
7. تقارير الورديات

![غرفة التحكم](docs/screenshots/01_overview_ar.png)

---

## 2. المعمارية

```mermaid
flowchart LR
  T[TK-101 خزان المعالجة<br/>مخلفات الفوسفات + F1/F2] --> C[TH-201 المُكثِّف]
  C -->|ماء مسترجَع| S[AT-201 محلّل pH·EC·TDS·العكارة·Na/Ca/Mg]
  S --> AI1{المحرّك 1<br/>LightGBM + قواعد MEWA/FAO-29}
  AI1 -->|مطابق للري| V1[V-201] --> R[TK-301 الخزان النظيف]
  AI1 -->|إعادة استخدام تعديني| V2[V-202] --> P[TK-302 ماء العمليات]
  AI1 -->|غير مطابق| V3[V-203 إعادة تدوير] --> T
  R --> AI2{المحرّك 2<br/>MLP + FAO-56}
  W[محطة الطقس + NDVI AS7265x + رطوبة التربة] --> AI2
  AI2 -->|أولوية 1| P1[القطعة 1 الكتان]
  AI2 --> P2[القطعة 2 قمح/شعير]
  AI2 --> P3[القطعة 3 نخيل/خضروات]
  P1 -.بذور.-> T
```

| الطبقة | التقنية |
|---|---|
| الواجهة | React 18 + TypeScript + Vite + Tailwind |
| قاعدة البيانات | SQLite (`namaa.db`) داخل المتصفح عبر **sql.js**، واستعلامات مُعامَلة (parameterized) |
| الذكاء الاصطناعي | نماذج مدرّبة في Python ومُصدَّرة إلى JSON مشفّر (AES-256-GCM)، تُنفَّذ محلياً بلغة TypeScript |
| العمل دون اتصال | Service Worker بتخزين مسبق لكل الملفات والخطوط وملف WASM، دون أي شبكة توزيع محتوى (CDN) خارجية |
| الهاردوير | التوأم الرقمي ⇄ بوابة ESP32-S3 الحية (WebSerial أو MQTT عبر WebSocket) |
| الأمن | تحكم بالصلاحيات حسب الدور، وتجزئة SHA-256 مملّحة، وسجل تدقيق متسلسل بالتجزئة، وحماية من تزييف الحساسات، وسياسة أمن محتوى صارمة (CSP) |

---

## 3. البيانات الحقيقية المستخدمة
كل الملفات في `data/raw/`، مع بصمة SHA-256 ومصدر كل ملف في `data/raw/PROVENANCE.json`:

| الملف | المحتوى | الحجم | المصدر |
|---|---|---|---|
| `open_meteo_arar_daily_2023_2024.csv` | مناخ عرعر اليومي (الحرارة العظمى والصغرى، والرطوبة، والرياح، والإشعاع الشمسي، والمطر، وET₀) | 731 يوماً | Open-Meteo Historical Weather API (ERA5) — 30.9753° شمالاً، 41.0381° شرقاً |
| `wq_liu_2021.csv` | تحاليل كيميائية لمياه جوفية | 378 عينة | Liu et al. 2021 عبر WQChartPy |
| `wq_yang_2020.csv` | تحاليل مياه جوفية | 1,184 عينة | Yang et al. 2020 عبر WQChartPy |
| `wq_moreno_merino_2021.csv` | تحاليل الأيونات الرئيسية | 2,124 عينة | Moreno Merino et al. 2021 عبر WQChartPy |
| `ecoirrigate_kolkata_unified_dataset.csv` | قراءات حساس رطوبة تربة سعوي كل 15 دقيقة | 21,312 قراءة | EcoIrrigate — Mendeley Data |

**الدمج مع النسب المخبرية ومعايير MEWA/FAO-29 (`ml_pipeline/build_dataset.py`):**
- **المحرّك 1:**
  - كل عينة ماء حقيقية (3,543 عينة بعد التنظيف) تُعامَل كماء مصدر يدخل المُكثِّف.
  - تمر بسيناريوهات المعالجة بالمخثّرات F1 وF2 وMF5250، مع فرق الصوديوم المخبري (من 36.78 إلى 362.26 ملغم/لتر).
  - تُحسب العكارة من منحنى الجرعة–الاستجابة المُعايَر، ويُضاف ضجيج حساسات بدقة أوراقها الفنية.
  - **التصنيف** = قواعد MEWA ∩ FAO-29.
- **المحرّك 2:**
  - 731 يوماً مناخياً × 3 محاصيل × قراءات رطوبة حقيقية، أُعيد قياسها لمدى تربة عرعر الطميية الرملية.
  - **الهدف** = عمق الري الإجمالي من موازنة FAO-56.

**تحقق مستقل:**
- **ET₀:** معادلة Penman-Monteith في النظام طابقت قيم Open-Meteo لعرعر بـ **R² = 0.991** (الجذر التربيعي لمتوسط مربعات الخطأ RMSE = 0.31 مم/يوم، على 731 يوماً).
- **معايرة حساس الرطوبة:** مستخرجة من 21,312 قراءة حقيقية: `VWC = −0.03274·ADC + 36.28` بمعامل R² = 0.928.

> **ملاحظة علمية:** هذه البيانات حقيقية ومنشورة، لكنها ليست قياسات من موقع التشغيل نفسه. القيم التالية **افتراضات هندسية** موسومة `ASSUMPTION` في `ml_pipeline/namaa_config.py`، وتُستبدل بقياسات الموقع:
> - تركيز Ca وMg بعد المعالجة.
> - منحنيات الجرعة–الاستجابة.
> - عمق الجذور تحت التنقيط.
> - نوع التربة.
> - علاقة NDVI بمعامل المحصول Kc.

---

## 4. تدريب واختبار نماذج الذكاء الاصطناعي (80% / 20%)
- **التقسيم:** 80% تدريب / 20% اختبار. التقسيم **طبقي** (Stratified) و**مُجمَّع حسب السجل الحقيقي** (Grouped)، فلا تظهر نسخ من نفس العينة الحقيقية في التدريب والاختبار معاً.
- **الاختيار:** يتم بالتحقق المتقاطع (3 طيات مُجمَّعة) على جزء التدريب فقط، ثم تقييم واحد على الاختبار المعزول.

### المحرّك 1 — تصنيف جودة الماء
28,344 صفاً: 22,672 للتدريب و5,672 للاختبار.

| التكرار | دقة التحقق المتقاطع | دقة الاختبار |
|---|---|---|
| 1 — ميزات الحساسات الخام | 99.37% | 99.40% |
| 2 — + ميزات المجال (SAR، وmeq، ونسبة TDS/EC) | 99.34% | 99.40% |
| 3 — + ميزات الهامش التنظيمي (المسافة المعيارية لكل حد MEWA/FAO-29) | 99.98% | 100.00% |
| **4 — الفائز: LightGBM** | **99.96%** | **100.00% ≥ 99.8% ✓** |

**مقارنة الخوارزميات (دقة الاختبار):**
- LightGBM: 100.00%
- RandomForest: 99.84%
- ExtraTrees: 99.67%
- XGBoost: 99.63%
- CatBoost: 99.56%
- Deep MLP: 97.00%

**مصفوفة الالتباس** على 5,672 صف اختبار: الري 1,863/1,863، والتعدين 3,057/3,057، وإعادة التدوير 752/752.

### المحرّك 2 — حجم الري
26,316 صفاً: 21,024 للتدريب و5,292 للاختبار.

| الخوارزمية | R² الاختبار | RMSE (مم/يوم) | MAE (مم/يوم) |
|---|---|---|---|
| **Deep MLP (الفائز)** | **0.99918 ≥ 0.998 ✓** | **0.196** | **0.140** |
| CatBoost | 0.99876 | 0.241 | 0.114 |
| LightGBM | 0.99835 | 0.278 | 0.148 |
| XGBoost | 0.99739 | 0.349 | 0.160 |
| ExtraTrees | 0.99406 | 0.527 | 0.275 |
| RandomForest | 0.99262 | 0.587 | 0.306 |

97.3% من تنبؤات الاختبار تقع ضمن ±0.5 مم/يوم.

### التطابق بين Python والمتصفح
يُشغَّل الأمر `npm run test:parity`. النماذج المشفّرة نفسها التي تُشحن للمتصفح تعطي:
- **المحرّك 1:** تطابقاً 300/300، بفرق احتمالات ≈ 10⁻²¹.
- **المحرّك 2:** فرقاً أقصى ≈ 10⁻¹⁴ مم.

> **تفسير الدقة العالية:** التصنيف المستهدف مُعرَّف بقواعد تنظيمية حتمية على قيم الحساسات، والنموذج يتعلّم تطبيقها رغم ضجيج القياس. هذا لا يغني عن تحقق ميداني مقابل تحاليل مختبر معتمد. لذلك تعمل المنصة بقناتين متوازيتين (النموذج + القواعد)، وتطبّق القرار الأكثر تحفّظاً، وتُطلق إنذاراً عند اختلافهما.

السجل الكامل: `ml_pipeline/training_log.txt` و`frontend/src/generated/metrics.json`.

---

## 5. التشغيل
```bash
# 1) خط الذكاء الاصطناعي (اختياري — المخرجات موجودة في المستودع)
cd ml_pipeline && pip install -r requirements.txt && ./run_pipeline.sh
# 2) الواجهة
cd frontend && npm ci && npm run dev        # تطوير
npm run build && npm run preview             # نسخة الإنتاج
npm run test:parity                          # تحقق تطابق الفيزياء والنماذج بين Python و TypeScript
```

**الدخول:**
- زر «دخول تجريبي فوري» (بدور مهندس عمليات).
- أو الحسابات التجريبية: `operator / Namaa@Op2026`، و`engineer / Namaa@Eng2026`، و`admin / Namaa@Admin2026`.

**العمل دون إنترنت:** افتح الرابط مرة واحدة، ثم اختر «إضافة إلى الشاشة الرئيسية».

**النشر:** يتم تلقائياً على GitHub Pages عبر `.github/workflows/deploy.yml` مع كل رفع إلى الفرع `main`.

---

## 6. الملاءمة للتعدين والصناعة السعودية
- **مواقع الفوسفات بالحدود الشمالية (وعد الشمال، الجلاميد):** يُركَّب النظام على دائرة المُكثِّف القائمة كوحدة جرعات وقياس إضافية.
- **المدن الصناعية (مدن):** المنطق نفسه يصلح لتدوير مياه العمليات نحو الري، بتعديل جدول الحدود فقط.
- **رؤية 2030 والاقتصاد الدائري للمياه:** يخفّض سحب المياه الجوفية غير المتجددة.
- **المسار التنظيمي:** البيئة التنظيمية التجريبية (Sandbox) لوزارة البيئة والمياه والزراعة.

---

## 7. خطة الهاردوير لإثبات المفهوم (PoC)
| المكوّن | الاختيار | الواجهة |
|---|---|---|
| البوابة | **ESP32-S3-DevKitC-1** (وحدة ESP32-S3-WROOM-1، Wi-Fi + BLE 5) | RS485 عبر MAX3485، وI²C، وMQTT، وLoRaWAN اختياري |
| pH / EC-TDS / العكارة | حساسات صناعية RS485 Modbus-RTU مقاومة للماء (IP68) | RS485 |
| Na⁺ / Ca²⁺ / Mg²⁺ | أقطاب انتقائية للأيونات (ISE) مع مرسلات | RS485 |
| منسوب الخزانات | JSN-SR04T | GPIO |
| رطوبة التربة | حساسات سعوية | ADC1 |
| الطقس لحساب ET₀ | BME280 + مقياس رياح + مقياس إشعاع | I²C، وعدّاد نبضات، وADC |
| NDVI | **AS7265x** (18 قناة بين 410 و940 نانومتر؛ NDVI من 680 و860 نانومتر) | I²C |
| المشغلات | صمامات كروية 24 فولت + مضخة جرعات تمعجية | مرحلات وPWM |

---

## 8. ملفات التوثيق
- [`docs/SOURCES_AND_ARCHITECTURE.md`](docs/SOURCES_AND_ARCHITECTURE.md) — المصادر، والنسب، والخوارزميات، ولغات البرمجة، والأمن.
- [`docs/HARDWARE_IOT_ROADMAP.md`](docs/HARDWARE_IOT_ROADMAP.md) — الدليل الهندسي للهاردوير وتوصيلات ESP32.
- [`docs/USER_MANUAL_DETAILED.md`](docs/USER_MANUAL_DETAILED.md) — شرح كل شاشة وكل خانة.

---

## 9. قائمة المصادر والمراجع العلمية والتنظيمية (References)

### أ. أبحاث المخثّرات الحيوية واسترجاع مياه مخلفات الفوسفات
1. Ettoumi, M., Jouini, M., El-bahi, A., Bergani, A., Taha, Y., Khalil, A., & Benzaazoua, M. (2025). *Extraction and application of flaxseed-derived bioflocculants for phosphate tailings densification.* **Journal of Water Process Engineering, 75**, 108001. DOI: [10.1016/j.jwpe.2025.108001](https://doi.org/10.1016/j.jwpe.2025.108001)
2. Ettoumi, M., Ait Rholofou, I., Jouini, M., Taha, Y., Khalil, A., & Benzaazoua, M. (2026). *Enhancing phosphate tailing densification using polyacrylamide grafted bioflocculants through simple, thermal, and microwave-assisted activation.* **Separation and Purification Technology**, 138353. DOI: [10.1016/j.seppur.2026.138353](https://doi.org/10.1016/j.seppur.2026.138353)
3. Hamraoui, L., Bergani, A., Ettoumi, M., Aboulaich, A., Taha, Y., Khalil, A., & Benzaazoua, M. (2024). *Towards a circular economy in the mining industry: Possible solutions for water recovery through advanced mineral tailings dewatering.* **Minerals, 14**(3), 319. DOI: [10.3390/min14030319](https://doi.org/10.3390/min14030319)
4. Ettoumi, M., Jouini, M., Neculita, C. M., Bouhlel, S., Coudert, L., & Benzaazoua, M. (2022). *Improvement of water recovery from phosphate sludge at the M'Dhilla Mine, Tunisia.* **Environmental Science and Pollution Research, 29**, 68965. DOI: [10.1007/s11356-022-20604-4](https://doi.org/10.1007/s11356-022-20604-4)
5. Lee, C. S., Robinson, J., & Chong, M. F. (2014). *A review on application of flocculants in wastewater treatment.* **Process Safety and Environmental Protection, 92**(6), 489–508. DOI: [10.1016/j.psep.2014.04.010](https://doi.org/10.1016/j.psep.2014.04.010)

### ب. المعايير التنظيمية
6. وزارة البيئة والمياه والزراعة (2025). *تحديث معايير ومواصفات مياه الصرف الصحي المعالجة* — قرار وزاري رقم 15138516 وتاريخ 10/7/1447هـ (الإصدار الأصلي 2021): pH 6.5–8.5، عكارة 5 NTU (ثلاثي)، TSS 10 ملغم/لتر. [mewa.gov.sa — StandardsForTreatedWastewater.pdf](https://www.mewa.gov.sa/ar/InformationCenter/DocsCenter/RulesLibrary/Documents/StandardsForTreatedWastewater.pdf)
7. وزارة البيئة والمياه والزراعة. *شروط وضوابط إعادة استخدام المياه المعالجة.* [ReuseOfTreatedWastewater.pdf](https://www.mewa.gov.sa/ar/InformationCenter/DocsCenter/RulesLibrary/Documents/ReuseOfTreatedWastewater.pdf)
8. وزارة البيئة والمياه والزراعة. *اللائحة التنفيذية لنظام المياه الخاصة بمهام وزارة البيئة والمياه والزراعة.* [FAOLEX sau220001](https://faolex.fao.org/docs/pdf/sau220001.pdf)
9. Ministry of Water and Electricity, KSA. *Executive Regulations of the Law of Treated Sewage Water and its Reuse* — TDS 2500 ppm, pH 6–8.4, Turbidity 5 NTU, Boron 0.75 mg/L. [FAOLEX sau165261E](https://faolex.fao.org/docs/pdf/sau165261E.pdf)
10. Ayers, R. S., & Westcot, D. W. (1985). *Water Quality for Agriculture.* **FAO Irrigation and Drainage Paper 29 Rev. 1.** FAO, Rome. ISBN 92-5-102263-1. [fao.org/3/T0234E](https://www.fao.org/3/T0234E/T0234E01.htm)
11. Rhoades, J. D., Kandiah, A., & Mashali, A. M. (1992). *The use of saline waters for crop production.* **FAO Irrigation and Drainage Paper 48** (معاملات التحويل TDS ≈ 640×EC و Σcations ≈ 10×EC). [fao.org/3/t0667e](https://www.fao.org/3/t0667e/t0667e02.htm)
12. Allen, R. G., Pereira, L. S., Raes, D., & Smith, M. (1998). *Crop Evapotranspiration — Guidelines for Computing Crop Water Requirements.* **FAO Irrigation and Drainage Paper 56.** FAO, Rome. ISBN 92-5-104219-5. [fao.org/3/X0490E](https://www.fao.org/3/X0490E/X0490E00.htm)
13. *Saudi wastewater reuse standards for agricultural irrigation: Riyadh treatment plants effluent compliance.* **Journal of King Saud University – Engineering Sciences** (مقارنة معايير وزارة المياه والكهرباء 2006 لـ TDS والعكارة وpH). [KSU PDF](https://engineering.ksu.edu.sa/sites/engineering.ksu.edu.sa/files/imce_images/jksues_sample_article.pdf)
14. ANSI/ISA-101.01-2015. *Human Machine Interfaces for Process Automation Systems.* International Society of Automation.
15. ISO 11064 (Parts 1–7). *Ergonomic design of control centres.* International Organization for Standardization.
16. ANSI/ISA-18.2-2016. *Management of Alarm Systems for the Process Industries.*

### ج. مصادر البيانات الحقيقية
17. Open-Meteo (2026). *Historical Weather API* (ERA5 / ERA5-Land reanalysis, Copernicus/ECMWF) — عرعر 30.9753°N, 41.0381°E، 2023-01-01 إلى 2024-12-31. [open-meteo.com/en/docs/historical-weather-api](https://open-meteo.com/en/docs/historical-weather-api).
18. Yang, J., Liu, H., Tang, Z., Peeters, L., & Ye, M. (2022). *Visualization of Aqueous Geochemical Data Using Python and WQChartPy.* **Groundwater.** DOI: [10.1111/gwat.13185](https://doi.org/10.1111/gwat.13185) — المستودع: [github.com/jyangfsu/WQChartPy](https://github.com/jyangfsu/WQChartPy) ويتضمّن بيانات Liu et al. 2021 و Yang et al. 2020 و Moreno Merino et al. 2021.
19. EcoIrrigate (2026). *Multi-Sensor Soil Moisture Monitoring Dataset from Kolkata, India (Jan–Apr 2025).* Mendeley Data, V1. DOI: [10.17632/8x4v7yy3ds.1](https://doi.org/10.17632/8x4v7yy3ds.1) — المستودع: [github.com/spyder0010/EcoIrrigate](https://github.com/spyder0010/EcoIrrigate)
20. مناخ عرعر المرجعي 1991–2020 (درجات الحرارة من رصد المحطة، والرطوبة والرياح والإشعاع من NASA POWER) — [climate-zone.com/climate/sa/arar](https://www.climate-zone.com/climate/sa/arar/)

### د. مراجع خوارزميات الذكاء الاصطناعي
21. Zegaar, A., Ounoki, S., & Telli, A. (2024). *Machine Learning For Groundwater Quality Classification: A Step Towards Economic and Sustainable Groundwater Quality Assessment Process.* **Water Resources Management, 38**(2), 621–637. DOI: [10.1007/s11269-023-03690-y](https://doi.org/10.1007/s11269-023-03690-y) — (LightGBM أفضل مصنّف لمؤشر جودة مياه الري).
22. Nasir, N. et al. (2022). *Water quality classification using machine learning algorithms.* **Journal of Water Process Engineering, 48**, 102920. DOI: [10.1016/j.jwpe.2022.102920](https://doi.org/10.1016/j.jwpe.2022.102920)
23. Hussein, E. E., Derdour, A., Zerouali, B., Almaliki, A., Wong, Y. J. et al. (2024). *Groundwater Quality Assessment and Irrigation Water Quality Index Prediction Using Machine Learning Algorithms.* **Water** (January 2024). [DOAJ record](https://doaj.org/article/3abc2b0d71a54cfdae7cd543d9fb91d3)
24. Acharki, S. et al. (2025). *Comparative assessment of empirical and hybrid machine learning models for estimating daily reference evapotranspiration in sub-humid and semi-arid climates.* **Scientific Reports.** [PMC11747515](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11747515/)
25. Farag, A. A. (2025). *Machine learning approaches for enhanced estimation of reference evapotranspiration (ETo): a comparative evaluation.* **Scientific Reports.** DOI: [10.1038/s41598-025-23166-w](https://doi.org/10.1038/s41598-025-23166-w)
26. *IoT and Ensemble Long-Short-Term-Memory-Based Evapotranspiration Forecasting for Riyadh* (2023). **Sensors, 23**(17), 7583. DOI: [10.3390/s23177583](https://doi.org/10.3390/s23177583)
27. Ke, G. et al. (2017). *LightGBM: A Highly Efficient Gradient Boosting Decision Tree.* NeurIPS 30.
28. Chen, T., & Guestrin, C. (2016). *XGBoost: A Scalable Tree Boosting System.* KDD '16. DOI: [10.1145/2939672.2939785](https://doi.org/10.1145/2939672.2939785)
29. Prokhorenkova, L. et al. (2018). *CatBoost: unbiased boosting with categorical features.* NeurIPS 31.
30. Breiman, L. (2001). *Random Forests.* **Machine Learning, 45**, 5–32. DOI: [10.1023/A:1010933404324](https://doi.org/10.1023/A:1010933404324)
31. Pedregosa, F. et al. (2011). *Scikit-learn: Machine Learning in Python.* **JMLR, 12**, 2825–2830.

### هـ. مراجع الهاردوير
32. Espressif Systems. *ESP32-S3-DevKitC-1 User Guide (v1.1)* و *ESP32-S3-WROOM-1/1U Datasheet v1.4.* [docs.espressif.com](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide.html)
33. ams-OSRAM. *AS7265x Smart 18-Channel VIS to NIR Spectral_ID 3-Sensor Chipset — Datasheet v1-04* (410–940 nm، FWHM 20 nm). [SparkFun mirror](https://cdn.sparkfun.com/assets/c/2/9/0/a/AS7265x_Datasheet.pdf)
34. DFRobot. *RS485 Industrial Water Quality pH (SEN0708), EC K=1 (SEN0706), Turbidity (SEN0710) sensors — Modbus-RTU, 4800 bps default.* [wiki.dfrobot.com](https://wiki.dfrobot.com/sen0708/)
35. Hach. *Intellical ISENA381 Sodium ISE — 0.023 to 23,000 mg/L Na⁺.* [cdn.hach.com](https://cdn.hach.com/7FYZVWYB/at/566bsjsq3nc5q3j5f6xq3nx/DOC0225380027_6ed.pdf)

---

</div>
