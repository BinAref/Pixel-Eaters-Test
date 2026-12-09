# Pixel Eaters

لعبة ألغاز محلية. أطلق الوحوش كي تلتهم البكسلات المطابقة لألوانها عبر مسار من الخلايا الفارغة المتصلة بأسفل اللوحة. يختار كل مفترس أقرب بكسل مطابق بحسب طول المسار المفتوح من منصته. تشير الخطوط المتموجة إلى أرضية اللوحة، والتخطيط المائل إلى الحواجز الحجرية. عندما تمتلئ المنصات وتعجز كل الوحوش عن الأكل، تنتهي المحاولة.

**للعب:** اختر **Code → Download ZIP** في GitHub، فك الضغط، ثم افتح `index.html` في متصفح حديث. اللعبة تعمل دون اتصال أو تثبيت. تجد إعدادات اللغة والمظهر والحركة والصوت في أعلى الشاشة. الموسيقى اختيارية. على الكمبيوتر استخدم مفاتيح 1–4 لاختيار الطوابير وP أو Escape للتوقف المؤقت. تعرض خريطة الجزر عشر جولات لكل مستوى، ويمكن التبديل بينها بالأسهم أو بالسحب على الهاتف.

تبدأ اللعبة على الجزيرة البلّورية. تضم الجزيرة أول عشر مراحل أساسية بصعوبة من 1 إلى 10. رُسمت المشاهد على شبكة اللعب نفسها، وكل بكسل من الرسم والخلفية قابل للالتهام. رُسمت المشاهد العشرة بالدقة نفسها، 36 × 36 بكسل. تبدأ بأربعة ألوان في مساحات واسعة وتصل إلى 13 لونًا. تبدأ الطوابير بمفترسين يستطيع كل منهم إكمال سعته من الألوان التي يمكن الوصول إليها، وتطول سلسلة الحركات المطلوبة تدريجيًا. يطابق مستوى الصعوبة رقم المرحلة حتى 100، ثم يتكرر من 90 إلى 100 في المراحل اللاحقة.

**التثبيت كتطبيق:** افتح [اللعبة](https://binaref.github.io/Pixel-Eaters-Test/) واختر «تثبيت اللعبة» عند ظهوره، أو ثبّتها من قائمة المتصفح. على iPhone أو iPad استخدم «مشاركة» ثم «إضافة إلى الشاشة الرئيسية» في Safari. بعد تحميل ملفات اللعبة أول مرة، يمكنك اللعب دون اتصال، وتُحفظ الجولات المكتملة على الجهاز.

يفتح زر «التحديات» خريطة المراحل السابقة البالغ عددها 938. في مرحلتها الأخيرة منصة واحدة ولا توجد مساعدات، وينهي اختيار اللون الخاطئ المحاولة بعد توقف الوحش. يُحفظ تقدّم المراحل الأساسية والتحديات كلٌّ على حدة.

يفتح زر المعرض معرض الخريطة الحالية ويعرض كل جولة بحالتها على الخريطة. اسحب بطاقات المعرض أفقيًا لتقليب صفحاته. لفتح كل جولات المراحل الأساسية أو التحديات في المعرض، انقر على الشعار عشر مرات متتالية خلال عشر ثوانٍ على الخريطة المطلوبة. من «معرض مراحلي» يمكنك إنشاء مرحلة من ملف PNG أو JPG أو WebP واختيار دقة البكسلة والصعوبة المطلوبة من 1 إلى 100. تُعالج الصور وتُحفظ المراحل المخصصة على الجهاز، ويمكن تعيينها إلى جولات على خريطتك. يمنح الفوز ثلاث نجوم دون مساعدات، ونجمتين مع مساعدة واحدة، ونجمة واحدة مع مساعدتين أو أكثر.

## تركيب رسوم الواجهة الأصلية

تستخدم الخريطة صورة الواجهة المقدّمة ولوحة المكونات المرفقة. أزيلت أزرار الجولات والأرقام الثابتة من خلفية العرض، وتظهر فوقها الأرقام وحالات الجولات من اللعبة. تُعرض الواجهة الطولية بالنسب نفسها على الهاتف والويب.

## Play in English

To install the [web app](https://binaref.github.io/Pixel-Eaters-Test/), use Install game or your browser's install menu. In Safari on iPhone and iPad, use Share → Add to Home Screen. After the game loads its files, it can run offline and completed stages are saved on the device.

On GitHub select **Code → Download ZIP**, extract it, and open `index.html` in a modern browser. The game runs offline with no installation. Switch to English from the top bar. Enable the optional soundtrack in settings. Use keys 1–4 to launch and P or Escape to pause. Each island contains ten stages, with arrows or swipe gestures to move between islands.

Send monsters to eat matching pixels accessible through open cells connected to the bottom of the board. Each monster chooses the shortest open route from its platform. Wavy lines mark the empty floor and diagonal hatching marks the stone barriers. The run ends if the platforms fill up and every monster stalls. The final stage uses one platform and no helpers. Exactly one color can complete its monster's capacity at each decision.

Crystal Island opens with the first ten main stages. The scenes were drawn at the resolution of the playable grid, with all background pixels playable. Open Challenges to play the previous 938 stages. Each map has its own gallery and progress. Level data is bundled in `js/campaign.js` and `js/levels.js`. See [LICENSES.txt](LICENSES.txt) for artwork and font credits.
