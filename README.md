<div dir="rtl">

# نماء (Namaa) — المواد المخثّرة الحيوية والري الذكي من أجل تعدين وزراعة مستدامين
### *Bio-flocculants and Smart Irrigation for Sustainable Mining and Agriculture*

**المنصة الحيّة (GitHub Pages):** https://fajralanazi.github.io/Namaa/
تعمل على الآيفون والآيباد والحاسب، وتعمل **دون إنترنت بالكامل** بعد أول تحميل (Service Worker + SQLite WebAssembly + نماذج ذكاء اصطناعي مشفّرة داخل المتصفح).

| | |
|---|---|
| **المصمّمة والمطوّرة والمعمارية الوحيدة للنظام** | **فجر عاطف العنزي (Fajr Atif Alanazi)** — قسم الهندسة الصناعية ومركز أبحاث التعدين، جامعة الحدود الشمالية، عرعر — GitHub: `FajrAlanazi` |
| **فريق بحث نماء** | فجر عاطف العنزي، هاجر محمد المجلاد، لميس سالم الحازمي، جوري محمد النصر |
| **المشرفة الأكاديمية** | د. منى التومي (Dr. Mouna Ettoumi) — مركز أبحاث التعدين، جامعة الحدود الشمالية |

---

## 1. الفكرة باختصار
يستهلك تعدين الفوسفات في المملكة نحو **1.5 م³ من الماء لكل طن خام**؛ أي قرابة **4.5 مليون م³ سنوياً** لإنتاج 3 ملايين طن، من احتياطي يقدَّر بـ **2.7 مليار طن** (منطقة الحدود الشمالية ≈ **7%** من الاحتياطي العالمي).
المخثّر الكيميائي التقليدي (بولي أكريلاميد **MF5250**، جرعة **60 g/tds**، استرجاع **83%**) يرفع الصوديوم في الماء المسترجَع من **36.78** إلى **362.26 ملغم/لتر** (≈10 أضعاف)، وهو غير قابل للتحلل الحيوي (0%) ويحمل خطر مونومرات الأكريلاميد.
**نماء** يستبدله بمخثّر حيوي من مخاط بذور الكتان (*Linum usitatissimum*):

| المادة | الجرعة (g/tds) | استرجاع الماء | الصوديوم (ملغم/لتر) | التحلل الحيوي |
|---|---|---|---|---|
| ماء خام (خط الأساس) | — | — | 36.78 | — |
| **F1** غير منقّى (تجميد −50°م 3 أيام، طحن 20 µm) | 200 – 900 | 78 – 84% | ≈ 35.00 | 100% |
| **F2** منقّى (ترسيب بإيثانول 95% لمدة ساعة) | 800 – 900 | 78% | ≈ 36.00 | 100% |
| MF5250 (بولي أكريلاميد) | 60 | 83% | 362.26 | 0% |

تركيب البذور: 50.7% كربوهيدرات، 20.3% زيوت، 17.2% بروتينات — الاستخلاص: نقع 1:10 عند 70°م لمدة 60 دقيقة ← طرد مركزي 4800 rpm.

ثم يربط النظام معالجة الماء بمحرّكَي ذكاء اصطناعي في **حلقة مغلقة**:
1. **المحرّك الأول — تشخيص جودة الماء والتوجيه الآلي:** يقرأ Na, Ca, Mg, EC, pH, العكارة, TDS, SAR ويقارنها بمعايير **وزارة البيئة والمياه والزراعة (MEWA)** و**FAO-29**؛ إن طابقت يفتح صمام الخزان النظيف وشبكة الري، وإلا يوجّه لإعادة الاستخدام في التعدين أو يعيد التدوير لخزان المعالجة ويعيد حساب جرعة F1/F2.
2. **المحرّك الثاني — الري الدقيق الواعي بالمناخ:** يحسب التبخر-نتح المرجعي (ET₀) بمعادلة **Penman-Monteith (FAO-56)** ويدمجه مع رطوبة التربة والإجهاد الطيفي (NDVI) لحساب **الحجم الدقيق باللتر والمتر المكعب وجدول الري** لكل قطعة، مع **أولوية مطلقة للقطعة 1 (الكتان)** لأنها مصدر بذور المخثّر الحيوي.

---

## 2. معمارية النظام

```mermaid
flowchart LR
  T[TK-101 خزان المعالجة<br/>مخلفات الفوسفات + F1/F2] --> C[مُكثِّف/مُرسِّب]
  C -->|ماء مسترجَع| S[حساسات pH·EC·TDS·عكارة·ISE Na/Ca/Mg]
  S --> AI1{المحرّك 1<br/>LightGBM + قناة قواعد MEWA/FAO-29}
  AI1 -->|مطابق للري| V1[V-201] --> R[TK-301 الخزان النظيف]
  AI1 -->|إعادة استخدام تعديني| V2[V-202] --> P[TK-302 ماء العمليات]
  AI1 -->|غير مطابق| V3[V-203 إعادة تدوير] --> T
  R --> AI2{المحرّك 2<br/>MLP + FAO-56 PM}
  W[محطة الطقس + NDVI AS7265x + رطوبة التربة] --> AI2
  AI2 -->|أولوية 1| P1[القطعة 1 الكتان]
  AI2 --> P2[القطعة 2 قمح/شعير]
  AI2 --> P3[القطعة 3 نخيل/خضروات]
  P1 -.بذور.-> T
```

| الطبقة | التقنية |
|---|---|
| واجهة غرفة التحكم | React 18 + TypeScript + Vite + Tailwind — نمط ISA-101 / ISO 11064، عربي RTL افتراضي + إنجليزي |
| قاعدة البيانات | SQLite (`namaa.db`) تُحمَّل في المتصفح عبر **sql.js (WebAssembly)** — استعلامات حقيقية مُعامَلة (parameterized) |
| الذكاء الاصطناعي | نماذج مدرّبة في Python ومُصدَّرة إلى JSON مشفّر (AES-256-GCM) وتُنفَّذ محلياً في JS — بلا أي خادم أو واجهة سحابية |
| العمل دون اتصال | Service Worker يخزّن كل الملفات والخطوط و WASM محلياً — صفر CDN خارجي |
| الهاردوير | وضع التوأم الرقمي ⇄ وضع ESP32 الحي (WebSerial / MQTT over WebSocket) |

---

## 3. البيانات الحقيقية المستخدمة (لا بيانات مختلَقة)
كل الملفات في `data/raw/` مع بصمة SHA-256 ومصدرها في `data/raw/PROVENANCE.json`:

| الملف | المحتوى | الحجم | المصدر |
|---|---|---|---|
| `open_meteo_arar_daily_2023_2024.csv` | مناخ عرعر اليومي الحقيقي (Tmax, Tmin, RH, الرياح, الإشعاع الشمسي, المطر, ET₀) | 731 يوماً | Open-Meteo Historical Weather API (ERA5) — خط العرض 30.9753 / الطول 41.0381 |
| `wq_liu_2021.csv` | تحاليل كيميائية حقيقية لمياه جوفية (pH, TDS, Ca, Mg, Na, K, Cl, SO₄, HCO₃) | 378 عينة | Liu et al. 2021 عبر مستودع WQChartPy |
| `wq_yang_2020.csv` | تحاليل حقيقية لمياه جوفية | 1,184 عينة | Yang et al. 2020 عبر WQChartPy |
| `wq_moreno_merino_2021.csv` | تحاليل حقيقية للأيونات الرئيسية | 2,124 عينة | Moreno Merino et al. 2021 عبر WQChartPy |
| `ecoirrigate_kolkata_unified_dataset.csv` | قراءات حقيقية لحساس رطوبة تربة سعوي كل 15 دقيقة | 21,312 قراءة | EcoIrrigate — Mendeley Data |

**كيف دُمجت مع نسب نماء ومعايير MEWA/FAO-29:**
- المحرّك 1: كل عينة ماء حقيقية (3,543 بعد التنظيف) تُعامَل كماء مصدر يدخل المُكثِّف، ثم تمرّ بسيناريوهات F1/F2/MF5250 بزيادات الصوديوم المخبرية (36.78 ← 362.26 ملغم/لتر) ومنحنى الجرعة-العكارة المعاير على نتائج المختبر، مع ضجيج حساسات بدقة الأوراق الفنية. التصنيف = قواعد MEWA ∩ FAO-29.
- المحرّك 2: 731 يوماً مناخياً حقيقياً × 3 محاصيل × قراءات رطوبة حقيقية (أُعيد قياسها خطياً لمدى تربة عرعر الرملية الطميية المفترض)، والهدف = عمق الري الإجمالي من موازنة FAO-56.
- **تحقق مستقل:** معادلة Penman-Monteith المنفَّذة في نماء طابقت قيم ET₀ التي تحسبها Open-Meteo لعرعر بـ **R² = 0.991** (RMSE = 0.31 مم/يوم، 731 يوماً).
- معايرة حساس الرطوبة (ADC → VWC%) استُخرجت بالمربعات الصغرى من 21,312 قراءة حقيقية: `VWC = −0.03274·ADC + 36.28` (R² = 0.928).

> **ملاحظة أمانة علمية:** البيانات أعلاه حقيقية ومنشورة، لكنها ليست قياسات من موقع نماء نفسه. حدود Ca/Mg بعد المعالجة، ومنحنيات الجرعة-الاستجابة، وعمق الجذور تحت التنقيط، ونوع التربة، وعلاقة NDVI–Kc هي **افتراضات هندسية موثّقة** (موسومة `ASSUMPTION` في `ml_pipeline/namaa_config.py`) تُستبدل بقياسات الموقع عند التجربة شبه الصناعية.

---

## 4. التدريب 80% / 20% والدقة
- تقسيم **80% تدريب / 20% اختبار** طبقي (Stratified) و**مُجمَّع حسب السجل الحقيقي** (Grouped) — فلا تظهر نسخ من نفس العينة الحقيقية في التدريب والاختبار معاً (منع تسرّب البيانات).
- اختيار النموذج بالتحقق المتقاطع (3-fold grouped CV) على جزء التدريب فقط، ثم تقييم واحد على جزء الاختبار المعزول.

**المحرّك 1 — تصنيف جودة الماء (28,344 صفاً: 22,672 تدريب / 5,672 اختبار):**

| التكرار | دقة CV | دقة الاختبار |
|---|---|---|
| 1 — ميزات الحساسات الخام | 99.37% | 99.40% |
| 2 — + ميزات المجال (SAR، meq، TDS/EC) | 99.34% | 99.40% |
| 3 — + ميزات الهامش التنظيمي (المسافة المعيارية لكل حد MEWA/FAO-29) | 99.98% | 100.00% |
| **4 — الفائز: LightGBM** | **99.96%** | **100.00%** |

مقارنة الخوارزميات (دقة الاختبار): LightGBM 100.00% · RandomForest 99.84% · ExtraTrees 99.67% · XGBoost 99.63% · CatBoost 99.56% · Deep MLP 97.00%.
مصفوفة الالتباس على 5,672 صف اختبار: ري 1,863/1,863 · تعدين 3,057/3,057 · إعادة تدوير 752/752. تطابق النموذج المصدَّر للمتصفح مع Python = **100%**.

**المحرّك 2 — حجم الري (26,316 صفاً: 21,024 تدريب / 5,292 اختبار):**

| الخوارزمية | R² الاختبار | RMSE (مم/يوم) |
|---|---|---|
| **Deep MLP (الفائز)** | **0.99918** | **0.185** |
| CatBoost | 0.99841 | 0.257 |
| LightGBM | 0.99820 | 0.274 |
| XGBoost | 0.99761 | 0.315 |
| ExtraTrees | 0.99601 | 0.408 |
| RandomForest | 0.99340 | 0.524 |

97.8% من تنبؤات الاختبار ضمن ±0.5 مم/يوم. فرق المخرجات بين المتصفح و Python ≈ 1.4×10⁻¹⁴.

> **تفسير صريح للدقة العالية:** التصنيف المستهدف مُعرَّف بقواعد تنظيمية حتمية على قيم الحساسات، والنموذج يتعلّم تطبيقها رغم ضجيج القياس — لذا الدقة على بيانات الاختبار عالية جداً. هذا لا يغني عن تحقق ميداني مقابل تحاليل مختبرية معتمدة، ولذلك تُشغِّل المنصة **قناتين متوازيتين** (النموذج + القواعد) وتختار القرار الأكثر تحفّظاً وتُطلق إنذاراً عند اختلافهما.

التفاصيل الكاملة: `ml_pipeline/training_log.txt` و`frontend/src/generated/metrics.json` ولوحة **"تدقيق التدريب 80/20"** داخل المنصة.

---

## 5. التشغيل السريع
```bash
# 1) خط الذكاء الاصطناعي (اختياري — المخرجات مرفوعة مسبقاً)
cd ml_pipeline && pip install -r requirements.txt && ./run_pipeline.sh
# 2) الواجهة
cd frontend && npm ci && npm run dev        # تطوير
npm run build && npm run preview             # نسخة الإنتاج
npm run test:parity                          # تحقق تطابق الفيزياء والنماذج بين Python و JS
```
**دخول تجريبي:** زر «دخول تجريبي» (مهندس عمليات) — أو الحسابات: `operator / Namaa@Op2026`، `engineer / Namaa@Eng2026`، `admin / Namaa@Admin2026` (كلمات مرور تجريبية؛ تُغيَّر قبل أي نشر صناعي).
**العمل دون إنترنت:** افتحي الرابط مرة واحدة على الآيفون/الآيباد ← «إضافة إلى الشاشة الرئيسية» ← تعمل المنصة بعدها دون اتصال.

---

## 6. الملاءمة للمصانع والتعدين السعودي
- **مواقع الفوسفات بالحدود الشمالية** (وعد الشمال، الجلاميد): يُركَّب النظام على دائرة المُكثِّف الحالية كوحدة جرعات وقياس إضافية، دون تغيير خط الإنتاج.
- **مدن «مدن» الصناعية والمناطق الجافة:** نفس المنطق ينطبق على أي ماء صناعي يُراد تدويره للري.
- **رؤية 2030 والاقتصاد الدائري للمياه:** خفض سحب المياه الجوفية غير المتجددة، وتحويل ماء التعدين من عبء إلى أصل زراعي.
- **المسار التنظيمي:** يُنفَّذ عبر البيئة التنظيمية التجريبية (Sandbox) لوزارة البيئة والمياه والزراعة كما ورد في ملف المخرج الأول.

## 7. ملخص حماية الخوارزميات والملكية الفكرية
- النماذج تُشحن **مضغوطة ومشفّرة AES-256-GCM** بمفتاح مشتق PBKDF2-SHA256 (150,000 تكرار) ومرتبط باسم الملف (AAD)، وتُفك داخل الذاكرة فقط بعد التحقق من نطاق النشر المرخّص.
- لا خرائط مصدر (source maps) في نسخة الإنتاج، والكود مصغّر.
- **حدّ صريح:** أي تطبيق ويب ثابت يعمل دون اتصال يحمل مفتاحه داخله؛ هذه الطبقة تمنع النسخ السهل وتثبت المصدر، ولا تعادل سرّية الخادم. الحماية القانونية الأساسية: براءة اختراع للنظام المتكامل (متى ثبتت جدّته) + حق المؤلف للبرمجيات + علامة تجارية للاسم — كما ورد في المخرج الأول.

## 8. خطة الهاردوير لإثبات المفهوم (PoC)
| المكوّن | الاختيار المقترح | الواجهة |
|---|---|---|
| البوابة | **ESP32-S3-DevKitC-1** (وحدة ESP32-S3-WROOM-1، Wi-Fi + BLE 5) | UART/RS485 عبر محوّل MAX3485، I²C، Wi-Fi MQTT، LoRaWAN عبر وحدة خارجية |
| pH | حساس صناعي RS485 Modbus-RTU (0–14، دقة ±0.15، IP68) | RS485 |
| EC/TDS | حساس توصيلية صناعي K=1 (RS485، تعويض حرارة) | RS485 |
| العكارة | حساس تشتت ضوئي 90° (0–1000 NTU، RS485) | RS485 |
| Na⁺ / Ca²⁺ / Mg²⁺ | أقطاب انتقائية للأيونات (ISE) مع مكبّر عالي الممانعة | ADC / RS485 |
| منسوب الخزانات | JSN-SR04T بالموجات فوق الصوتية | GPIO |
| رطوبة التربة | حساسات سعوية (معايرة من البيانات الحقيقية أعلاه) | ADC |
| الطقس لـ ET₀ | BME280 + مقياس رياح + مقياس إشعاع شمسي | I²C / نبضات |
| NDVI | **AS7265x** — 18 قناة 410–940 نانومتر (NDVI من 680 و 860 نانومتر) | I²C / UART |
| المشغلات | صمامات كروية كهربائية 12/24 فولت + مضخة تمعجية لجرعات F1/F2 | مرحلات / PWM |

الدليل الكامل بالأسلاك والسجلات وبنية رسائل MQTT: [`docs/HARDWARE_IOT_ROADMAP.md`](docs/HARDWARE_IOT_ROADMAP.md).

## 9. ملفات التوثيق
- [`docs/SOURCES_AND_ARCHITECTURE.md`](docs/SOURCES_AND_ARCHITECTURE.md) — المصادر والنسب والخوارزميات ولغات البرمجة والحماية بالتفصيل.
- [`docs/HARDWARE_IOT_ROADMAP.md`](docs/HARDWARE_IOT_ROADMAP.md) — الدليل الهندسي للهاردوير وتوصيلات ESP32.
- [`docs/USER_MANUAL_DETAILED.md`](docs/USER_MANUAL_DETAILED.md) — شرح كل شاشة وكل خانة بالتفصيل.

---

## 10. قائمة المصادر والمراجع الكاملة (References)

### أ. أبحاث مختبر نماء ومركز أبحاث التعدين
1. Ettoumi, M., Jouini, M., El-bahi, A., Bergani, A., Taha, Y., Khalil, A., & Benzaazoua, M. (2025). *Extraction and application of flaxseed-derived bioflocculants for phosphate tailings densification.* **Journal of Water Process Engineering, 75**, 108001. DOI: [10.1016/j.jwpe.2025.108001](https://doi.org/10.1016/j.jwpe.2025.108001)
2. Ettoumi, M., Ait Rholofou, I., Jouini, M., Taha, Y., Khalil, A., & Benzaazoua, M. (2026). *Enhancing phosphate tailing densification using polyacrylamide grafted bioflocculants through simple, thermal, and microwave-assisted activation.* **Separation and Purification Technology**, 138353. DOI: [10.1016/j.seppur.2026.138353](https://doi.org/10.1016/j.seppur.2026.138353)
3. Hamraoui, L., Bergani, A., Ettoumi, M., Aboulaich, A., Taha, Y., Khalil, A., & Benzaazoua, M. (2024). *Towards a circular economy in the mining industry: Possible solutions for water recovery through advanced mineral tailings dewatering.* **Minerals, 14**(3), 319. DOI: [10.3390/min14030319](https://doi.org/10.3390/min14030319)
4. Ettoumi, M., Jouini, M., Neculita, C. M., Bouhlel, S., Coudert, L., & Benzaazoua, M. (2022). *Improvement of water recovery from phosphate sludge at the M'Dhilla Mine, Tunisia.* **Environmental Science and Pollution Research, 29**, 68965. DOI: [10.1007/s11356-022-20604-4](https://doi.org/10.1007/s11356-022-20604-4)
5. Lee, C. S., Robinson, J., & Chong, M. F. (2014). *A review on application of flocculants in wastewater treatment.* **Process Safety and Environmental Protection, 92**(6), 489–508. DOI: [10.1016/j.psep.2014.04.010](https://doi.org/10.1016/j.psep.2014.04.010)
6. فريق نماء (2026). *نموذج تسليم المخرج الأول — برنامج تحدي الابتكار الجامعي، النسخة الثانية 2026* (جامعة الحدود الشمالية).

### ب. المعايير التنظيمية
7. وزارة البيئة والمياه والزراعة (2025). *تحديث معايير ومواصفات مياه الصرف الصحي المعالجة* — قرار وزاري رقم 15138516 وتاريخ 10/7/1447هـ (الإصدار الأصلي 2021): pH 6.5–8.5، عكارة 5 NTU (ثلاثي)، TSS 10 ملغم/لتر. [mewa.gov.sa — StandardsForTreatedWastewater.pdf](https://www.mewa.gov.sa/ar/InformationCenter/DocsCenter/RulesLibrary/Documents/StandardsForTreatedWastewater.pdf)
8. وزارة البيئة والمياه والزراعة. *شروط وضوابط إعادة استخدام المياه المعالجة.* [ReuseOfTreatedWastewater.pdf](https://www.mewa.gov.sa/ar/InformationCenter/DocsCenter/RulesLibrary/Documents/ReuseOfTreatedWastewater.pdf)
9. وزارة البيئة والمياه والزراعة. *اللائحة التنفيذية لنظام المياه الخاصة بمهام وزارة البيئة والمياه والزراعة.* [FAOLEX sau220001](https://faolex.fao.org/docs/pdf/sau220001.pdf)
10. Ministry of Water and Electricity, KSA. *Executive Regulations of the Law of Treated Sewage Water and its Reuse* — TDS 2500 ppm, pH 6–8.4, Turbidity 5 NTU, Boron 0.75 mg/L. [FAOLEX sau165261E](https://faolex.fao.org/docs/pdf/sau165261E.pdf)
11. Ayers, R. S., & Westcot, D. W. (1985). *Water Quality for Agriculture.* **FAO Irrigation and Drainage Paper 29 Rev. 1.** FAO, Rome. ISBN 92-5-102263-1. [fao.org/3/T0234E](https://www.fao.org/3/T0234E/T0234E01.htm)
12. Rhoades, J. D., Kandiah, A., & Mashali, A. M. (1992). *The use of saline waters for crop production.* **FAO Irrigation and Drainage Paper 48** (معاملات التحويل TDS ≈ 640×EC و Σcations ≈ 10×EC). [fao.org/3/t0667e](https://www.fao.org/3/t0667e/t0667e02.htm)
13. Allen, R. G., Pereira, L. S., Raes, D., & Smith, M. (1998). *Crop Evapotranspiration — Guidelines for Computing Crop Water Requirements.* **FAO Irrigation and Drainage Paper 56.** FAO, Rome. ISBN 92-5-104219-5. [fao.org/3/X0490E](https://www.fao.org/3/X0490E/X0490E00.htm)
14. *Saudi wastewater reuse standards for agricultural irrigation: Riyadh treatment plants effluent compliance.* **Journal of King Saud University – Engineering Sciences** (مقارنة معايير وزارة المياه والكهرباء 2006 لـ TDS والعكارة وpH). [KSU PDF](https://engineering.ksu.edu.sa/sites/engineering.ksu.edu.sa/files/imce_images/jksues_sample_article.pdf)
15. ANSI/ISA-101.01-2015. *Human Machine Interfaces for Process Automation Systems.* International Society of Automation.
16. ISO 11064 (Parts 1–7). *Ergonomic design of control centres.* International Organization for Standardization.
17. ANSI/ISA-18.2-2016. *Management of Alarm Systems for the Process Industries.*

### ج. مصادر البيانات الحقيقية
18. Open-Meteo (2026). *Historical Weather API* (ERA5 / ERA5-Land reanalysis, Copernicus/ECMWF) — عرعر 30.9753°N, 41.0381°E، 2023-01-01 إلى 2024-12-31. [open-meteo.com/en/docs/historical-weather-api](https://open-meteo.com/en/docs/historical-weather-api) — الترخيص CC BY 4.0.
19. Yang, J., Liu, H., Tang, Z., Peeters, L., & Ye, M. (2022). *Visualization of Aqueous Geochemical Data Using Python and WQChartPy.* **Groundwater.** DOI: [10.1111/gwat.13185](https://doi.org/10.1111/gwat.13185) — المستودع: [github.com/jyangfsu/WQChartPy](https://github.com/jyangfsu/WQChartPy) (GPL-3.0) ويتضمّن بيانات Liu et al. 2021 و Yang et al. 2020 و Moreno Merino et al. 2021.
20. EcoIrrigate (2026). *Multi-Sensor Soil Moisture Monitoring Dataset from Kolkata, India (Jan–Apr 2025).* Mendeley Data, V1. DOI: [10.17632/8x4v7yy3ds.1](https://doi.org/10.17632/8x4v7yy3ds.1) — المستودع: [github.com/spyder0010/EcoIrrigate](https://github.com/spyder0010/EcoIrrigate)
21. مناخ عرعر المرجعي 1991–2020 (درجات الحرارة من رصد المحطة، والرطوبة والرياح والإشعاع من NASA POWER) — [climate-zone.com/climate/sa/arar](https://www.climate-zone.com/climate/sa/arar/)

### د. مراجع خوارزميات الذكاء الاصطناعي
22. Zegaar, A., Ounoki, S., & Telli, A. (2024). *Machine Learning For Groundwater Quality Classification: A Step Towards Economic and Sustainable Groundwater Quality Assessment Process.* **Water Resources Management, 38**(2), 621–637. DOI: [10.1007/s11269-023-03690-y](https://doi.org/10.1007/s11269-023-03690-y) — (LightGBM أفضل مصنّف لمؤشر جودة مياه الري).
23. Nasir, N. et al. (2022). *Water quality classification using machine learning algorithms.* **Journal of Water Process Engineering, 48**, 102920. DOI: [10.1016/j.jwpe.2022.102920](https://doi.org/10.1016/j.jwpe.2022.102920)
24. Hussein, E. E., Derdour, A., Zerouali, B., Almaliki, A., Wong, Y. J. et al. (2024). *Groundwater Quality Assessment and Irrigation Water Quality Index Prediction Using Machine Learning Algorithms.* **Water** (January 2024). [DOAJ record](https://doaj.org/article/3abc2b0d71a54cfdae7cd543d9fb91d3)
25. Acharki, S. et al. (2025). *Comparative assessment of empirical and hybrid machine learning models for estimating daily reference evapotranspiration in sub-humid and semi-arid climates.* **Scientific Reports.** [PMC11747515](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11747515/)
26. Farag, A. A. (2025). *Machine learning approaches for enhanced estimation of reference evapotranspiration (ETo): a comparative evaluation.* **Scientific Reports.** DOI: [10.1038/s41598-025-23166-w](https://doi.org/10.1038/s41598-025-23166-w)
27. *IoT and Ensemble Long-Short-Term-Memory-Based Evapotranspiration Forecasting for Riyadh* (2023). **Sensors, 23**(17), 7583. DOI: [10.3390/s23177583](https://doi.org/10.3390/s23177583)
28. Ke, G. et al. (2017). *LightGBM: A Highly Efficient Gradient Boosting Decision Tree.* NeurIPS 30.
29. Chen, T., & Guestrin, C. (2016). *XGBoost: A Scalable Tree Boosting System.* KDD '16. DOI: [10.1145/2939672.2939785](https://doi.org/10.1145/2939672.2939785)
30. Prokhorenkova, L. et al. (2018). *CatBoost: unbiased boosting with categorical features.* NeurIPS 31.
31. Breiman, L. (2001). *Random Forests.* **Machine Learning, 45**, 5–32. DOI: [10.1023/A:1010933404324](https://doi.org/10.1023/A:1010933404324)
32. Pedregosa, F. et al. (2011). *Scikit-learn: Machine Learning in Python.* **JMLR, 12**, 2825–2830.

### هـ. مراجع الهاردوير
33. Espressif Systems. *ESP32-S3-DevKitC-1 User Guide (v1.1)* و *ESP32-S3-WROOM-1/1U Datasheet v1.4.* [docs.espressif.com](https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide.html)
34. ams-OSRAM. *AS7265x Smart 18-Channel VIS to NIR Spectral_ID 3-Sensor Chipset — Datasheet v1-04* (410–940 nm، FWHM 20 nm). [SparkFun mirror](https://cdn.sparkfun.com/assets/c/2/9/0/a/AS7265x_Datasheet.pdf)
35. DFRobot. *RS485 Industrial Water Quality pH (SEN0708), EC K=1 (SEN0706), Turbidity (SEN0710) sensors — Modbus-RTU, 4800 bps default.* [wiki.dfrobot.com](https://wiki.dfrobot.com/sen0708/)
36. Hach. *Intellical ISENA381 Sodium ISE — 0.023 to 23,000 mg/L Na⁺.* [cdn.hach.com](https://cdn.hach.com/7FYZVWYB/at/566bsjsq3nc5q3j5f6xq3nx/DOC0225380027_6ed.pdf)

---

## 11. الحقوق
© 2026 **فجر عاطف العنزي (Fajr Atif Alanazi)** — جامعة الحدود الشمالية. جميع الحقوق محفوظة لتصميم النظام والبرمجيات وخوارزميات القرار.
بيانات الطرف الثالث في `data/raw/` تبقى تحت تراخيصها الأصلية (Open-Meteo: CC BY 4.0 · WQChartPy: GPL-3.0 · EcoIrrigate: ترخيص سجل Mendeley Data).

</div>
