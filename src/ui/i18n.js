'use strict';
// Arabic interface. The widget's code writes English; this file swaps what is shown, in place, when the
// language is Arabic, and puts the English back when it is not. Only the widget's own labels are listed
// here: titles, prompts, commands and file names never match, so they are left exactly as written.
(() => {
  const D = {
    // permission and questions
    'Allow': 'سماح', 'Always': 'دائمًا', 'Deny': 'رفض', 'Answer in app': 'الرد من التطبيق', 'Or type your own answer…': 'أو اكتب إجابتك…',
    'Send': 'إرسال', 'Next': 'التالي', 'Back': 'رجوع', 'Close': 'إغلاق', 'Cross off': 'إخفاء', 'Jump to this agent’s window': 'الانتقال إلى نافذة هذا الوكيل',
    'Jump to this agent\'s window': 'الانتقال إلى نافذة هذا الوكيل', 'Jump to window': 'الانتقال إلى النافذة',
    // header
    'History': 'السجلّ', 'From your phone': 'من هاتفك', 'Phone inbox': 'وارد الهاتف', 'Sound': 'الصوت', 'Toggle sound': 'الصوت', 'Collapse': 'طيّ', 'Expand': 'فتح',
    'Hide to tray': 'إخفاء', 'Hide': 'إخفاء', 'Open ربعي': 'فتح ربعي', 'Open': 'فتح',
    // empty states
    'No agents running': 'لا يوجد وكيل يعمل الآن',
    'Send a prompt in any Claude Code session and its buddy shows up here. Sessions that were already open need a restart first.': 'أرسل طلبًا في أي جلسة Claude Code وسيظهر رفيقها هنا. الجلسات المفتوحة مسبقًا تحتاج إلى إعادة تشغيل أولًا.',
    'Connect Claude Code': 'اربط Claude Code',
    'One click adds ربعي to your Claude Code settings so every session can report here. Your existing settings are backed up and left untouched.': 'بنقرة واحدة يُضاف ربعي إلى إعدادات Claude Code لتظهر كل جلسة هنا. تُحفظ نسخة من إعداداتك الحالية ولا تتغيّر.',
    'Connect': 'ربط', 'Not connected to Claude Code': 'غير مرتبط بـ Claude Code',
    // detail
    'Plan': 'الخطة', 'Steps': 'الخطوات', 'No steps yet in this turn.': 'لا توجد خطوات بعد في هذه الجولة.', 'Files changed': 'الملفات المعدّلة', 'Terminal': 'الطرفية',
    'Last message': 'آخر رسالة', 'Earlier in this session': 'سابقًا في هذه الجلسة', 'Next instruction': 'التعليمة التالية',
    'Tell this agent what to do next': 'اكتب للوكيل ما يفعله بعد ذلك', 'Continue in a new terminal': 'المتابعة في طرفية جديدة', 'demo': 'تجريبي',
    // new task
    '+ New task': '+ مهمة جديدة', 'What should the agent do?': 'ما المطلوب من الوكيل؟', 'Folder to work in (full path)': 'مجلد العمل (المسار الكامل)',
    'Start agent': 'تشغيل وكيل', 'Cancel': 'إلغاء', 'Opens a new terminal in that folder and starts Claude Code with your prompt.': 'تُفتح طرفية جديدة في ذلك المجلد ويبدأ Claude Code بطلبك.',
    // history
    'Today': 'اليوم', 'Yesterday': 'أمس', 'Ended before the agent reported a result.': 'انتهت قبل أن يذكر الوكيل النتيجة.', 'The agent finished without a closing message.': 'أنهى الوكيل عمله دون رسالة ختامية.',
    '✓ Done': '✓ تم', 'Error': 'خطأ', 'Stopped early': 'توقّف مبكرًا', 'Nothing finished yet': 'لم تكتمل أي مهمة بعد',
    'Clear history': 'مسح السجلّ', 'Click again to clear': 'انقر مرة أخرى للمسح',
    'When an agent finishes a task, its result is listed here.': 'عندما ينهي وكيل مهمة تظهر نتيجتها هنا.',
    'Search title, prompt, result, project or file': 'ابحث في العنوان أو الطلب أو النتيجة أو المشروع أو الملف', 'Search history': 'البحث في السجلّ',
    'No finished task matches this search': 'لا توجد مهمة مكتملة تطابق هذا البحث', 'Searches the title, prompt, result, project and file names.': 'يشمل البحث العنوان والطلب والنتيجة والمشروع وأسماء الملفات.',
    'Keep for': 'مدة الحفظ', 'Keep history for': 'مدة حفظ السجلّ',
    // weekly recap
    'Tasks finished': 'مهام مكتملة', 'Lines changed': 'أسطر معدّلة', 'Permissions answered in ربعي': 'أذونات أُجيبت من ربعي',
    'Drop to put the file path in the prompt': 'أفلت الملف لوضع مساره في الطلب',
    // keyboard shortcuts
    'Keyboard shortcuts': 'اختصارات لوحة المفاتيح', 'They work anywhere on the computer while ربعي is running.': 'تعمل في أي مكان على الحاسوب ما دام ربعي يعمل.',
    'Shortcuts work in the desktop app only.': 'تعمل الاختصارات في تطبيق سطح المكتب فقط.', 'Show or hide ربعي': 'إظهار ربعي أو إخفاؤه', 'Open the pill': 'فتح الشريط',
    'Go to the agent that needs you': 'الانتقال إلى الوكيل الذي يحتاجك', 'Allow the waiting request': 'السماح بالطلب المنتظر', 'New task': 'مهمة جديدة',
    'Click, then press the new keys': 'انقر ثم اضغط المفاتيح الجديدة', 'Press the new keys… (Esc to cancel)': 'اضغط المفاتيح الجديدة… (Esc للإلغاء)',
    'Another app already uses these keys': 'تطبيق آخر يستخدم هذه المفاتيح', 'Another shortcut here already uses these keys': 'اختصار آخر هنا يستخدم هذه المفاتيح', 'Windows refused these keys': 'رفض Windows هذه المفاتيح',
    'Allows only when exactly one request is waiting, and shows what it allowed.': 'يسمح فقط عندما يكون هناك طلب واحد منتظر، ويعرض ما سمح به.', 'Reset to defaults': 'استعادة الافتراضي',
    'No permission request is waiting': 'لا يوجد طلب إذن منتظر', 'No agent is waiting for you': 'لا يوجد وكيل ينتظرك',
    'Sounds': 'الأصوات', 'Volume': 'مستوى الصوت', 'Play': 'استماع', 'Turn sound on': 'تشغيل الصوت',
    'Sound is off, so none of these will play.': 'الصوت متوقف، فلن يُسمع أي منها.',
    'Made on this computer from simple notes; each lasts under a second.': 'نغمات بسيطة تُصنع على هذا الحاسوب، ومدة كل منها أقل من ثانية.',
    'An agent starts a task': 'وكيل يبدأ مهمة', 'An agent asks for permission': 'وكيل يطلب إذنًا', 'An agent asks you a question': 'وكيل يطرح عليك سؤالًا',
    'A task is done': 'اكتملت مهمة', 'A task stopped with an error': 'توقفت مهمة بسبب خطأ', 'Something new from your phone': 'وصل شيء جديد من هاتفك',
    'Codex · approvals from ربعي': 'Codex · الموافقات من ربعي', 'Gemini CLI · watch only': 'Gemini CLI · للمتابعة فقط', 'Cursor · watch only': 'Cursor · للمتابعة فقط',
    'Connected to Codex — open Codex and trust ربعي’s hooks with /hooks': 'تم الربط مع Codex — افتح Codex ووافق على خطافات ربعي عبر ‎/hooks',
    'Connected to Gemini CLI — watch only: answer permissions in the terminal': 'تم الربط مع Gemini CLI — للمتابعة فقط: أجب عن طلبات الإذن في الطرفية',
    'Connected to Cursor — watch only': 'تم الربط مع Cursor — للمتابعة فقط',
    'Read posts on this computer': 'قراءة المنشورات على هذا الحاسوب', 'Reading posts': 'قراءة المنشورات',
    'Transcript language': 'لغة النص المكتوب', 'ربعي copied its data to its new folder (~/.rabei). The old folder could not be moved, so it was left in place.': 'نسخ ربعي بياناته إلى مجلده الجديد (~/.rabei). تعذّر نقل المجلد القديم فبقي في مكانه.', 'ربعي could not move its data to its new folder (~/.rabei), so it keeps using the old one for now.': 'تعذّر على ربعي نقل بياناته إلى مجلده الجديد (~/.rabei)، فهو يستخدم المجلد القديم حاليًا.', 'Auto (Arabic or English)': 'تلقائي (العربية أو الإنجليزية)', 'Arabic': 'العربية', 'English': 'الإنجليزية',
    'Caption and frames only: almost no speech was found (the video may be music)': 'الوصف واللقطات فقط: لم يُعثر على كلام تقريبًا (قد يكون الفيديو موسيقى)',
    'Downloads the video to this computer to transcribe it and take a few frames, then deletes the video. Instagram may block it at any time.': 'يُنزَّل الفيديو إلى هذا الحاسوب لكتابة كلامه وأخذ بضع لقطات منه، ثم يُحذف الفيديو. قد يمنع Instagram ذلك في أي وقت.',
    'Ready: yt-dlp, ffmpeg and whisper were found on this computer.': 'جاهز: وُجدت برامج yt-dlp وffmpeg وwhisper على هذا الحاسوب.',
    'Not read yet': 'لم يُقرأ بعد', 'Waiting to be read': 'ينتظر القراءة', 'Reading the post…': 'يقرأ المنشور…', 'Fetching the images…': 'يجلب الصور…', 'Downloading the video…': 'ينزّل الفيديو…',
    'Taking frames and sound…': 'يأخذ اللقطات والصوت…', 'Transcribing… this can take a few minutes': 'يكتب الكلام… قد يستغرق ذلك بضع دقائق',
    'Read ✓': 'قُرئ ✓', 'Read in part': 'قُرئ جزئيًا', 'Caption only': 'الوصف فقط', 'Could not read': 'تعذّرت القراءة',
    'Read now': 'اقرأه الآن', 'Read again': 'اقرأه مجددًا', 'Copy path': 'نسخ المسار',
    'Only http and https links can be read': 'لا تُقرأ إلا روابط http وhttps',
    'Transcript: the video has no sound.': 'النص المكتوب: الفيديو بلا صوت.', 'Stopped before it finished': 'توقفت القراءة قبل أن تكتمل', 'Continue this agent in its own app': 'تابع هذا الوكيل في تطبيقه',
    'Off at first: it plays every time you give an agent a task.': 'متوقف في البداية: يُسمع في كل مرة تعطي فيها وكيلًا مهمة.',
    'Use at least Ctrl or Alt with one letter, number or F-key': 'استخدم Ctrl أو Alt على الأقل مع حرف أو رقم أو مفتاح F',
    'Busiest day': 'أكثر الأيام عملًا', 'Top project': 'المشروع الأبرز', 'Project names in the image': 'أسماء المشاريع في الصورة', 'Export as image': 'تصدير صورة',
    // inbox
    'Copied ✓': 'تم النسخ ✓', 'Could not copy': 'تعذّر النسخ', 'Phone': 'الهاتف', 'Copy prompt': 'نسخ الطلب', 'Copy link': 'نسخ الرابط', 'Not done': 'لم يُنجز', 'Done': 'تم', 'Remove': 'حذف',
    'Send from your phone': 'الإرسال من هاتفك', 'Relay': 'المرحّل', 'Off': 'إيقاف', 'Save': 'حفظ', 'Bot token from @BotFather': 'رمز البوت من @BotFather',
    'Connecting to Telegram…': 'جارٍ الاتصال بـ Telegram…', 'Send permission requests to my phone (the command text goes through Telegram)': 'أرسل طلبات الإذن إلى هاتفي (يمرّ نص الأمر عبر Telegram)',
    'Make your own bot in Telegram with @BotFather, then paste its token here. It stays on this computer.': 'أنشئ بوتك الخاص في Telegram عبر @BotFather، ثم الصق رمزه هنا. يبقى على هذا الحاسوب.',
    'Forget this bot': 'نسيان هذا البوت', 'Notion integration secret': 'المفتاح السري لاتصال Notion', 'Link to the database': 'رابط قاعدة البيانات',
    'Create an integration at notion.so/profile/integrations, connect it to your inbox database, then paste both here. They stay on this computer.': 'أنشئ اتصالًا من notion.so/profile/integrations واربطه بقاعدة بيانات الوارد، ثم الصق الاثنين هنا. يبقيان على هذا الحاسوب.',
    'Reading your Notion database ✓  New pages with a link show up here within about 20 seconds.': 'تُقرأ قاعدة بياناتك في Notion ✓  الصفحات الجديدة التي فيها رابط تظهر هنا خلال 20 ثانية تقريبًا.',
    'Connecting to Notion…': 'جارٍ الاتصال بـ Notion…', 'Forget this database': 'نسيان قاعدة البيانات', 'Your relay address (https://…)': 'عنوان المرحّل (https://…)', 'Relay key': 'مفتاح المرحّل',
    'Deploy your own free relay (see docs/phone-setup.md), then paste its address and key here. An iPhone Shortcut sends links to it and ربعي collects them.': 'انشر مرحّلك المجاني الخاص (راجع docs/phone-setup.md)، ثم الصق عنوانه ومفتاحه هنا. يرسل اختصار iPhone الروابط إليه ويجمعها ربعي.',
    'Forget this relay': 'نسيان هذا المرحّل',
    'Pick Telegram, Notion or your own relay to send reels and links from your phone to this computer. Telegram can also show permission requests on your phone.': 'اختر Telegram أو Notion أو مرحّلك الخاص لإرسال المقاطع والروابط من هاتفك إلى هذا الحاسوب. يستطيع Telegram أيضًا عرض طلبات الإذن على هاتفك.',
    'Nothing sent yet': 'لم يصل شيء بعد', 'Share a reel or a link from your phone and it lands here, ready to hand to an agent.': 'شارك مقطعًا أو رابطًا من هاتفك فيصل إلى هنا، جاهزًا لتسليمه إلى وكيل.',
    'New from your phone': 'جديد من هاتفك',
    // plan usage and the diff view
    'Character': 'الشخصية', 'Choose character': 'اختيار الشخصية', 'Choose the character that shows for every agent.': 'اختر الشخصية التي تظهر لكل وكيل.',
    '5 hours': '5 ساعات', 'This week': 'هذا الأسبوع', 'Plan usage: waiting for a reply in a Claude Code terminal': 'استخدام الخطة: بانتظار ردّ في طرفية Claude Code',
    'Plan usage shows after your next Claude Code reply in a terminal': 'يظهر استخدام الخطة بعد ردّ Claude Code التالي في الطرفية',
    'You already have your own status line in Claude Code, so ربعي left it alone': 'لديك سطر حالة خاص بك في Claude Code، لذلك لم يغيّره ربعي',
    'Show the changes': 'عرض التغييرات', 'No changes recorded for this file': 'لا توجد تغييرات مسجّلة لهذا الملف', '… the rest is not shown': '… الباقي غير معروض',
    // activity lines from the engine
    'Complete': 'اكتملت', 'Planned': 'مخطّطة', 'Starting': 'يبدأ', 'Ready': 'جاهز', 'Resumed': 'استُؤنفت', 'Thinking…': 'يفكّر…', 'needs permission': 'يحتاج إلى إذن', 'asks a question': 'يسأل سؤالًا',
    'Waiting in the app': 'ينتظر في التطبيق', 'Waiting for you': 'ينتظرك', 'needs permission — answer in the app': 'يحتاج إلى إذن — أجب من التطبيق', 'Done — waiting for you': 'انتهى — ينتظرك',
    'Permission denied': 'رُفض الإذن', 'Compacting context…': 'يضغط السياق…', 'Allowed ✓': 'سُمح ✓', 'Always allowed for this session ✓': 'مسموح دائمًا في هذه الجلسة ✓', 'Denied': 'رُفض',
    'Searching the web': 'يبحث في الويب', 'Planning': 'يخطّط', 'Updating the plan': 'يحدّث الخطة', 'Update plan': 'تحديث الخطة', 'Ask a question': 'طرح سؤال',
    // messages from the app
    'Demo agent — nothing to jump to': 'وكيل تجريبي — لا نافذة له', 'Could not find that window': 'تعذّر العثور على تلك النافذة', 'Connected — start or restart a Claude Code session': 'تم الربط — ابدأ جلسة Claude Code أو أعد تشغيلها',
    'Demo agent — nothing to continue': 'وكيل تجريبي — لا شيء لمتابعته', 'Continuing in a new terminal': 'المتابعة في طرفية جديدة', 'Agent started in a new terminal': 'بدأ الوكيل في طرفية جديدة',
    'Write what the agent should do first': 'اكتب أولًا ما المطلوب من الوكيل', 'That folder does not exist': 'هذا المجلد غير موجود', 'That session cannot be continued': 'لا يمكن متابعة هذه الجلسة',
    'no window found for this agent': 'لا توجد نافذة لهذا الوكيل', 'this agent has no window to jump to': 'لا نافذة لهذا الوكيل',
    'Telegram refused the request': 'رفض Telegram الطلب', 'Could not reach Telegram': 'تعذّر الوصول إلى Telegram', 'Notion refused the request': 'رفض Notion الطلب', 'Could not reach Notion': 'تعذّر الوصول إلى Notion',
    'The relay refused the key': 'رفض المرحّل المفتاح', 'The relay answered unexpectedly': 'ردّ المرحّل بشكل غير متوقع', 'Could not reach the relay': 'تعذّر الوصول إلى المرحّل',
    'That does not look like a Notion database link': 'هذا لا يبدو رابط قاعدة بيانات Notion', 'That does not look like a web address': 'هذا لا يبدو عنوان ويب',
    'The relay address must start with https://': 'يجب أن يبدأ عنوان المرحّل بـ https://', 'The key must be at least 16 characters': 'يجب ألا يقلّ المفتاح عن 16 حرفًا',
  };
  const steps = (n) => (n >= 3 && n <= 10 ? 'خطوات' : 'خطوة');
  const one = '(\\S+)';
  const P = [
    [/^(\d+) steps?$/, (m) => (+m[1] === 2 ? 'خطوتان' : m[1] + ' ' + steps(+m[1]))],
    [/^(\d+) files?$/, (m) => (+m[1] === 2 ? 'ملفان' : m[1] + ' ' + (+m[1] >= 3 && +m[1] <= 10 ? 'ملفات' : 'ملف'))],
    [/^(\d+) failed$/, (m) => 'فشل ' + m[1]],
    [/^(\d+) tasks?$/, (m) => (+m[1] === 1 ? 'مهمة واحدة' : +m[1] === 2 ? 'مهمتان' : m[1] + ' ' + (+m[1] >= 3 && +m[1] <= 10 ? 'مهام' : 'مهمة'))],
    [/^vs (\d+) last week$/, (m) => 'مقابل ' + m[1] + ' الأسبوع الماضي'],
    [/^Last week may be incomplete: history is kept for (\d+) days\.$/, (m) => 'قد يكون الأسبوع الماضي ناقصًا: يُحفظ السجلّ ' + m[1] + ' ' + (+m[1] >= 3 && +m[1] <= 10 ? 'أيام' : 'يومًا') + ' فقط.'],
    [/^Allowed from the keyboard: (.+)$/, (m) => 'سُمح من لوحة المفاتيح: ' + m[1]],
    [/^(\d+) requests are waiting — answer them in the widget$/, (m) => m[1] + ' طلبات تنتظر — أجب عنها من الواجهة'],
    [/^(\d+) of (\d+)$/, (m) => m[1] + ' من ' + m[2]],
    [/^This removes (\d+) older tasks?\. Click again to confirm$/, (m) => (+m[1] === 1 ? 'ستُحذف مهمة أقدم واحدة' : 'ستُحذف ' + m[1] + ' من المهام الأقدم') + '. انقر مرة أخرى للتأكيد'],
    [/^(\d+) days$/, (m) => m[1] + ' ' + (+m[1] >= 3 && +m[1] <= 10 ? 'أيام' : 'يومًا')],
    [/^Kept on this computer for (\d+) days\.$/, (m) => 'تُحفظ على هذا الحاسوب ' + m[1] + ' ' + (+m[1] >= 3 && +m[1] <= 10 ? 'أيام' : 'يومًا') + '.'],
    [/^Resets (.+)$/, (m) => 'يتجدّد ' + (m[1] === 'Today' ? 'اليوم' : m[1] === 'Yesterday' ? 'أمس' : m[1])], [/^line (\d+)$/, (m) => 'السطر ' + m[1]],
    [/^(Today|Yesterday) (\d\d:\d\d)$/, (m) => (m[1] === 'Today' ? 'اليوم' : 'أمس') + ' ' + m[2]],
    [/^(\d+) subagents? running$/, (m) => m[1] + ' ' + (+m[1] >= 3 && +m[1] <= 10 ? 'وكلاء فرعيين يعملون' : 'وكيل فرعي يعمل')],
    [new RegExp('^Reading ' + one + '$'), (m) => 'يقرأ ' + m[1]], [new RegExp('^Read ' + one + '$'), (m) => 'قراءة ' + m[1]],
    [new RegExp('^Editing ' + one + '$'), (m) => 'يعدّل ' + m[1]], [new RegExp('^Edit ' + one + '$'), (m) => 'تعديل ' + m[1]],
    [new RegExp('^Writing ' + one + '$'), (m) => 'يكتب ' + m[1]], [new RegExp('^Write ' + one + '$'), (m) => 'كتابة ' + m[1]],
    [/^Searching (“.*”)$/, (m) => 'يبحث عن ' + m[1]], [/^Search (“.*”)$/, (m) => 'بحث ' + m[1]], [/^Web search (“.*”)$/, (m) => 'بحث في الويب ' + m[1]],
    [new RegExp('^Finding ' + one + '$'), (m) => 'يبحث عن ' + m[1]], [new RegExp('^Find ' + one + '$'), (m) => 'إيجاد ' + m[1]],
    [new RegExp('^Fetching ' + one + '$'), (m) => 'يجلب ' + m[1]], [new RegExp('^Fetch ' + one + '$'), (m) => 'جلب ' + m[1]],
    [/^Running agent · (.+)$/, (m) => 'يشغّل وكيلًا · ' + m[1]], [/^Agent · (.+)$/, (m) => 'وكيل · ' + m[1]],
    [/^Plan · (.+)$/, (m) => 'الخطة · ' + m[1]], [/^Skill · (.+)$/, (m) => 'مهارة · ' + m[1]], [/^Loading skill (.+)$/, (m) => 'يحمّل المهارة ' + m[1]],
    [/^Running (.+)$/, (m) => 'يشغّل ' + m[1]], [/^Using (.+)$/, (m) => 'يستخدم ' + m[1]], [/^Stopped: (.+)$/, (m) => 'توقّف: ' + m[1]],
    [/^Allow (.+) for the rest of this session$/, (m) => 'السماح بـ ' + m[1] + ' حتى نهاية هذه الجلسة'],
    [/^Open (@\S+) in Telegram and send it this code:$/, (m) => 'افتح ' + m[1] + ' في Telegram وأرسل إليه هذا الرمز:'],
    [/^Connected to (@\S+|your bot) ✓ {2}Share any reel or link to that chat\.$/, (m) => 'متصل بـ ' + (m[1] === 'your bot' ? 'بوتك' : m[1]) + ' ✓  شارك أي مقطع أو رابط في تلك المحادثة.'],
    [/^Collecting from (\S+) ✓ {2}Links sent from your Shortcut show up here within about 20 seconds\.$/, (m) => 'يجمع من ' + m[1] + ' ✓  الروابط المرسلة من اختصارك تظهر هنا خلال 20 ثانية تقريبًا.'],
    [/^Connecting to (\S+)…$/, (m) => 'جارٍ الاتصال بـ ' + m[1] + '…'],
    [/^Could not open a terminal: (.+)$/, (m) => 'تعذّر فتح طرفية: ' + m[1]], [/^Could not update settings\.json: (.+)$/, (m) => 'تعذّر تحديث settings.json: ' + m[1]], [/^Could not update (.+?\.json): (.+)$/, (m) => 'تعذّر تحديث ' + m[1] + ': ' + m[2]],
    // Reading posts (src/reader.js): the reasons a read is partial or could not be done
    [/^Not available on this computer: install (\S+) \((.+)\)$/, (m) => 'غير موجود على هذا الحاسوب: ثبّت ' + m[1] + ' (' + m[2] + ')'],
    [/^(?:A post of (\d+) images|A picture post): only its caption is read; the images could not be fetched: (.+)$/, (m) => (m[1] ? 'منشور من ' + m[1] + ' صور' : 'منشور صورة') + ': قُرئ وصفه فقط، وتعذّر جلب الصور: ' + m[2]],
    [/^Images: only (\d+) of the (\d+) images could be fetched\.$/, (m) => 'الصور: جُلبت ' + m[1] + ' من ' + m[2] + ' صور فقط.'],
    [/^(\d+) video slides?: not transcribed; only (?:their cover images are|its cover image is) saved\.$/, (m) => 'شرائح الفيديو (' + m[1] + '): لم يُكتب كلامها، وحُفظت صورة غلافها فقط.'],
    [/^The video is (\S+) long; ربعي reads videos up to (\d+) minutes$/, (m) => 'طول الفيديو ' + m[1] + '، وربعي يقرأ الفيديوهات حتى ' + m[2] + ' دقائق'],
    [/^ffmpeg is not available on this computer, so the video was not downloaded: install it with "(.+)"$/, (m) => 'برنامج ffmpeg غير موجود على هذا الحاسوب، فلم يُنزَّل الفيديو. ثبّته بالأمر: ' + m[1]],
    [/^yt-dlp is not available on this computer: install it with "(.+)"$/, (m) => 'برنامج yt-dlp غير موجود على هذا الحاسوب. ثبّته بالأمر: ' + m[1]],
    [/^Transcript: whisper is not available on this computer: install it with "(.+)"$/, (m) => 'النص المكتوب: برنامج whisper غير موجود على هذا الحاسوب. ثبّته بالأمر: ' + m[1]],
    [/^(Could not read the post|The video could not be downloaded): Instagram refused without a login or is limiting requests \((.+)\)$/, (m) => (m[1] === 'Could not read the post' ? 'تعذّرت قراءة المنشور' : 'تعذّر تنزيل الفيديو') + ': رفض Instagram دون تسجيل دخول، أو يحدّ من الطلبات (' + m[2] + ')'],
    [/^Could not read the post: (.+)$/, (m) => 'تعذّرت قراءة المنشور: ' + m[1]], [/^The video could not be downloaded: (.+)$/, (m) => 'تعذّر تنزيل الفيديو: ' + m[1]],
    [/^The video was skipped: it is longer than (\d+) minutes or larger than (\d+) MB$/, (m) => 'تُخطّي الفيديو: أطول من ' + m[1] + ' دقائق أو أكبر من ' + m[2] + ' ميغابايت'],
    [/^The video is larger than (\d+) MB$/, (m) => 'الفيديو أكبر من ' + m[1] + ' ميغابايت'],
    [/^(Sound|Frames|Transcript): (?:Taking the sound|Taking frames|Transcribing) (?:took longer than (\S+) and was stopped|failed: (.+))$/, (m) => ({ Sound: 'الصوت', Frames: 'اللقطات', Transcript: 'النص المكتوب' }[m[1]]) + ': ' + (m[2] ? 'استغرق أكثر من ' + m[2] + ' فأُوقف' : 'فشل: ' + m[3])],
    [/^(Reading the post|Downloading the video) took longer than (\S+) and was stopped$/, (m) => (m[1] === 'Reading the post' ? 'قراءة المنشور' : 'تنزيل الفيديو') + ' استغرقت أكثر من ' + m[2] + ' فأُوقفت'],
    [/^Caption and frames only: no Arabic or English speech found \(Whisper heard mostly (.+)\)$/, (m) => 'الوصف واللقطات فقط: لم يُعثر على كلام بالعربية أو الإنجليزية (سمع Whisper في الغالب: ' + m[1] + ')'],
    [/^Transcript: Checking the language (?:took longer than (\S+) and was stopped|failed: (.+))$/, (m) => 'النص المكتوب: فحص اللغة ' + (m[1] ? 'استغرق أكثر من ' + m[1] + ' فأُوقف' : 'فشل: ' + m[2])],
    [/^Stopped by an error: (.+)$/, (m) => 'توقفت بسبب خطأ: ' + m[1]],
    [/^Transcript: unreliable — little clear speech was found \(the video may be mostly music or noise\), so the words below may be wrong or made up\.$/, () => 'النص المكتوب: غير موثوق، فلم يُعثر على كلام واضح (قد يكون الفيديو موسيقى أو ضجيجًا في معظمه)، وقد تكون كلماته خاطئة أو مختلَقة.'],
  ];
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  let lang = 'en';

  function tr(src, node) {
    const k = src.trim();
    if (!k) return null;
    if (k === 'step' || k === 'steps') { // the number sits in the element before this text
      const prev = node && node.previousSibling; const n = prev ? parseInt(prev.textContent, 10) : NaN;
      return src.replace(k, steps(Number.isFinite(n) ? n : 1));
    }
    if (Object.prototype.hasOwnProperty.call(D, k)) return src.replace(k, D[k]);
    for (const [re, fn] of P) { const m = re.exec(k); if (m) return src.replace(k, fn(m)); }
    return null;
  }
  function text(n) {
    const host = n.parentElement; // code, commands, output and links are never translated
    if (host && host.closest('pre, .cmd, .out, .ilink, .irc, .dl:not(.h)')) return; // .irc: a post's own caption and transcript
    if (n.__ar !== undefined && n.nodeValue === n.__ar) { if (lang !== 'ar') { n.nodeValue = n.__en; n.__ar = undefined; } return; }
    n.__ar = undefined;
    if (lang !== 'ar') return;
    const out = tr(n.nodeValue, n);
    if (out != null && out !== n.nodeValue) { n.__en = n.nodeValue; n.__ar = out; n.nodeValue = out; }
  }
  function attrs(e) {
    const st = e.__i18n || (e.__i18n = {});
    for (const a of ATTRS) {
      const v = e.getAttribute(a);
      if (v == null) continue;
      const rec = st[a];
      if (rec && v === rec.ar) { if (lang !== 'ar') { e.setAttribute(a, rec.en); st[a] = null; } continue; }
      st[a] = null;
      if (lang !== 'ar') continue;
      const out = tr(v, null);
      if (out != null && out !== v) { st[a] = { en: v, ar: out }; e.setAttribute(a, out); }
    }
  }
  function walk(root) {
    if (root.nodeType === 3) { text(root); return; }
    if (root.nodeType !== 1) return;
    attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = w.nextNode(); n; n = w.nextNode()) (n.nodeType === 3 ? text(n) : attrs(n));
  }
  const obs = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') text(m.target);
      else if (m.type === 'attributes') attrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  });
  function set(next) {
    next = next === 'ar' ? 'ar' : 'en';
    if (next === lang) return;
    lang = next;
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    walk(document.body);
  }
  document.addEventListener('DOMContentLoaded', () => obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS }));
  window.RabeiI18n = { set, tr: (s) => tr(s, null), get lang() { return lang; } };
})();
