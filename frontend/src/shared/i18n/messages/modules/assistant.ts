import { translations } from '../translations';

export const assistant = translations(
  {
    'module.assistant': 'Assistant',
    'error.assistantUnavailable':
      'L’assistant n’a pas répondu. Réessayez dans un moment, ou saisissez l’opération vous-même.',
    'error.assistantQuota':
      'Le forfait mensuel de l’assistant est épuisé. La saisie à la main reste possible.',
    'error.featureNotInPlan': 'Votre offre ne comprend pas cette fonction.',

    'assistant.subtitle':
      'Dites ou photographiez une opération : son formulaire s’ouvre déjà rempli. Rien n’est enregistré sans vous.',
    'assistant.unavailable':
      'L’assistant n’est pas disponible pour le moment. Tout le reste de l’application fonctionne.',
    'assistant.notInPlan': 'Votre offre ne comprend pas l’assistant.',
    'assistant.voiceNotInPlan':
      'Votre offre ne comprend pas le bouton Dicter. Le micro du clavier de votre téléphone fait le même travail dans le champ de texte.',
    'assistant.photoNotInPlan': 'Votre offre ne comprend pas la lecture des photos.',
    'assistant.privacy':
      'Votre phrase ou votre photo est envoyée à {name}, qui la lit. Vos clients, fournisseurs, produits et montants enregistrés ne sont pas envoyés.',
    'assistant.privacyVoice':
      'Le bouton Dicter utilise votre navigateur, qui peut transmettre le son à son éditeur.',
    'assistant.manual': 'Saisir à la main',

    'assistant.text': 'Décrivez l’opération, ou posez une question',
    'assistant.examples': 'Par exemple :',
    'assistant.example.purchase':
      'J’ai acheté 10 cartons de montres à 2,50 euros la pièce chez Saatçi',
    'assistant.example.expense': 'Hier, taxi pour l’aéroport, 45 euros',
    'assistant.example.sale': 'Karim a pris 5 montres à 2 500 dinars, il paie vendredi',
    'assistant.example.question': 'Combien me doit Karim ?',
    'assistant.textRequired': 'Écrivez au moins quelques mots.',
    'assistant.prepare': 'Préparer',
    'assistant.reading': 'Lecture en cours. Cela peut prendre une minute.',

    'assistant.mic': 'Dicter',
    'assistant.stopMic': 'Terminer',
    'assistant.listening': 'Parlez. La dictée s’arrête quand vous faites une pause.',
    'assistant.spokenLanguage': 'Langue parlée',
    'assistant.micUnsupported':
      'Ce navigateur ne propose pas la dictée. Utilisez le micro du clavier de votre téléphone, ou Chrome.',
    'assistant.micBlocked':
      'Le micro est bloqué. Autorisez-le pour ce site dans les réglages du navigateur.',
    'assistant.micMissing': 'Aucun micro n’a été trouvé.',
    'assistant.micSilent': 'Rien n’a été entendu. Réessayez plus près du micro.',
    'assistant.micOffline': 'La dictée a besoin d’une connexion à Internet.',
    'assistant.micFailed': 'La dictée n’a pas fonctionné. Écrivez la phrase, ou réessayez.',

    'assistant.document': 'Photo ou PDF',
    'assistant.documentHint':
      '{count, plural, one {Une page au plus} other {# pages au plus}}. Posez le papier à plat, en pleine lumière.',
    'assistant.documentKind': 'Nature du document',
    'assistant.document.purchase': 'Facture d’achat de marchandise',
    'assistant.document.expense': 'Reçu ou facture d’une dépense',
    'assistant.chooseFile': 'Prendre ou choisir une photo',
    'assistant.otherFile': 'Choisir une autre photo',
    'assistant.unreadable':
      'Ce fichier ne peut pas être ouvert. Choisissez une photo JPG, PNG ou WebP, ou un PDF sans mot de passe.',
    'assistant.skippedPages':
      '{count, plural, one {Une page de ce document ne sera pas lue} other {# pages de ce document ne seront pas lues}}. Ajoutez vous-même ce qu’il y manque.',
    'assistant.pages': 'Document à lire',
    'assistant.page': 'Page {number}',
    'assistant.openPage': 'Agrandir la page {number}',

    'assistant.usage': 'Utilisation ce mois-ci',
    'assistant.usageShare': '{rate} % du forfait mensuel utilisé',
    'assistant.usageNone': 'Personne n’a utilisé l’assistant ce mois-ci.',
    'assistant.usageHint':
      '{number} jetons sur {total}. Un jeton est un petit morceau de texte ou d’image lu ou écrit par le service.',
    'assistant.requests': '{count, plural, one {# demande} other {# demandes}}',
    'assistant.requestsFailed': '{count, plural, one {# sans réponse} other {# sans réponse}}',

    'assistant.prepared': 'Prérempli par l’assistant',
    'assistant.checkAll':
      'Rien n’est encore enregistré. L’assistant peut se tromper : vérifiez chaque champ avant d’enregistrer.',
    'assistant.editText': 'Corriger la phrase et recommencer',
    'assistant.notAttached':
      'L’opération est enregistrée, mais le document n’a pas pu y être joint. Ajoutez-le depuis sa fiche.',
    'assistant.heard': 'Indiqué : « {name} »',
    'assistant.whichOne': '« {name} » : de quelle fiche s’agit-il ?',
    'assistant.noneLike': 'Aucune fiche ne ressemble à « {name} ».',
    'assistant.candidates': 'Fiches possibles',
    'assistant.create': 'Créer « {name} »',
    'product.contentOf': 'Contenu d’une unité « {name} » ({unit})',
    'product.completeLater': 'Le reste de sa fiche se complète plus tard.',

    'assistant.notice.unit':
      '{name} n’a pas de conditionnement « {unit} » : choisissez l’unité, et vérifiez la quantité et le prix.',
    'assistant.notice.packaging':
      '{name} : {number} pièces par {unit} annoncées, {total} sur la fiche du produit. La fiche est utilisée pour le calcul.',
    'assistant.notice.total':
      'Le total annoncé est {total}, mais les lignes font {amount}. Une ligne a pu être mal lue.',
    'assistant.notice.duplicate': 'Cette facture semble déjà enregistrée : {code}.',
    'assistant.notice.file': 'Ce fichier est déjà joint à {code}.',
    'assistant.notice.see': 'Voir {code}',
    'assistant.notice.date': 'La date lue, {date}, est dans le futur. La date du jour la remplace.',
    'assistant.notice.currency':
      'Les prix ont été annoncés en {currency}. Une vente s’enregistre en dinars : convertissez-les.',
    'assistant.notice.centimes':
      'Un montant a été dit en millions ou en milliards. S’il est en centimes, corrigez-le : un million de centimes fait 10 000 DA.',

    'assistant.notUnderstood':
      'Aucune opération n’a été reconnue. Dites ce que vous avez acheté, vendu ou payé, avec le montant.',
    'assistant.mayNotRecord': 'Votre rôle ne permet pas d’enregistrer cette opération.',
    'assistant.mayNotSee': 'Votre rôle ne donne pas accès à ce chiffre.',
    'assistant.whichCustomer': 'De quel client s’agit-il ?',
    'assistant.whichProduct': 'De quel produit s’agit-il ?',
    'assistant.whichTrip': 'De quel voyage s’agit-il ?',
    'assistant.seeDetails': 'Voir le détail',
    'assistant.balance': 'Reste à payer',
    'assistant.lastSale': 'Dernière vente le {date}',
    'assistant.lastCost': 'Coût de revient du dernier arrivage',
    'assistant.profit': 'Résultat',
    'assistant.period': 'Du {date} au {label}',

    'permission.group.assistant': 'Assistant',
    'permission.use_ai_extraction': 'Préremplir une opération depuis une phrase ou une photo',
    'permission.use_voice_assistant': 'Dicter une opération',
    'permission.view_ai_usage': 'Voir l’utilisation de l’assistant',

    'admin.assistant': 'Assistant',
    'admin.assistantState': 'État',
    'admin.assistantReady': 'Clé renseignée',
    'admin.assistantNoKey': 'Aucune clé valable : l’assistant est indisponible',
    'admin.assistantMonth': 'Jetons consommés ce mois-ci, tous espaces',
    'admin.assistantDay': 'Demandes des dernières 24 heures',
    'admin.assistantFailed': '{count, plural, one {# sans réponse} other {# sans réponse}}',
    'admin.assistantError': 'Dernière erreur du service',
    'admin.usage.ai_tokens': 'Jetons de l’assistant ce mois-ci',
    'admin.aiEnabled': 'Assistant disponible',
    'admin.aiEnabledHint':
      'Le désactiver l’arrête pour tous les espaces, par exemple si son coût dérape. La saisie à la main continue.',
  },
  {
    'module.assistant': 'Assistant',
    'error.assistantUnavailable':
      'The assistant did not answer. Try again in a moment, or enter the operation yourself.',
    'error.assistantQuota':
      'The assistant’s monthly allowance is used up. You can still enter everything by hand.',
    'error.featureNotInPlan': 'Your plan does not include this feature.',

    'assistant.subtitle':
      'Say or photograph an operation and its form opens already filled in. Nothing is saved without you.',
    'assistant.unavailable':
      'The assistant is not available right now. The rest of the application works as usual.',
    'assistant.notInPlan': 'Your plan does not include the assistant.',
    'assistant.voiceNotInPlan':
      'Your plan does not include the Dictate button. Your phone keyboard’s microphone does the same job in the text field.',
    'assistant.photoNotInPlan': 'Your plan does not include reading photos.',
    'assistant.privacy':
      'Your sentence or photo is sent to {name}, which reads it. Your saved customers, suppliers, products and amounts are not sent.',
    'assistant.privacyVoice':
      'The Dictate button uses your browser, which may pass the sound on to its publisher.',
    'assistant.manual': 'Enter by hand',

    'assistant.text': 'Describe the operation, or ask a question',
    'assistant.examples': 'For example:',
    'assistant.example.purchase': 'I bought 10 cartons of watches at 2.50 euros apiece from Saatçi',
    'assistant.example.expense': 'Yesterday, taxi to the airport, 45 euros',
    'assistant.example.sale': 'Karim took 5 watches at 2,500 dinars, he pays on Friday',
    'assistant.example.question': 'How much does Karim owe me?',
    'assistant.textRequired': 'Write at least a few words.',
    'assistant.prepare': 'Prepare',
    'assistant.reading': 'Reading. This can take a minute.',

    'assistant.mic': 'Dictate',
    'assistant.stopMic': 'Finish',
    'assistant.listening': 'Speak now. Dictation stops when you pause.',
    'assistant.spokenLanguage': 'Spoken language',
    'assistant.micUnsupported':
      'This browser has no dictation. Use your phone keyboard’s microphone, or Chrome.',
    'assistant.micBlocked':
      'The microphone is blocked. Allow it for this site in your browser settings.',
    'assistant.micMissing': 'No microphone was found.',
    'assistant.micSilent': 'Nothing was heard. Try again closer to the microphone.',
    'assistant.micOffline': 'Dictation needs an Internet connection.',
    'assistant.micFailed': 'Dictation did not work. Type the sentence, or try again.',

    'assistant.document': 'Photo or PDF',
    'assistant.documentHint':
      '{count, plural, one {One page at most} other {# pages at most}}. Lay the paper flat, in good light.',
    'assistant.documentKind': 'Kind of document',
    'assistant.document.purchase': 'Supplier invoice for goods',
    'assistant.document.expense': 'Receipt or invoice for an expense',
    'assistant.chooseFile': 'Take or choose a photo',
    'assistant.otherFile': 'Choose another photo',
    'assistant.unreadable':
      'This file cannot be opened. Choose a JPG, PNG or WebP photo, or a PDF without a password.',
    'assistant.skippedPages':
      '{count, plural, one {One page of this document will not be read} other {# pages of this document will not be read}}. Add what is missing yourself.',
    'assistant.pages': 'Document to read',
    'assistant.page': 'Page {number}',
    'assistant.openPage': 'Enlarge page {number}',

    'assistant.usage': 'Usage this month',
    'assistant.usageShare': '{rate}% of the monthly allowance used',
    'assistant.usageNone': 'Nobody has used the assistant this month.',
    'assistant.usageHint':
      '{number} tokens out of {total}. A token is a small piece of text or image read or written by the service.',
    'assistant.requests': '{count, plural, one {# request} other {# requests}}',
    'assistant.requestsFailed':
      '{count, plural, one {# without an answer} other {# without an answer}}',

    'assistant.prepared': 'Filled in by the assistant',
    'assistant.checkAll':
      'Nothing is saved yet. The assistant can be wrong: check every field before saving.',
    'assistant.editText': 'Correct the sentence and start again',
    'assistant.notAttached':
      'The operation is saved, but the document could not be attached. Add it from its page.',
    'assistant.heard': 'Given as “{name}”',
    'assistant.whichOne': '“{name}”: which record is it?',
    'assistant.noneLike': 'No record looks like “{name}”.',
    'assistant.candidates': 'Possible records',
    'assistant.create': 'Create “{name}”',
    'product.contentOf': 'Content of one “{name}” ({unit})',
    'product.completeLater': 'The rest of its record can be completed later.',

    'assistant.notice.unit':
      '{name} has no “{unit}” packaging: choose the unit, and check the quantity and the price.',
    'assistant.notice.packaging':
      '{name}: {number} pieces per {unit} were stated, the product record says {total}. The record is used for the calculation.',
    'assistant.notice.total':
      'The stated total is {total}, but the lines add up to {amount}. A line may have been misread.',
    'assistant.notice.duplicate': 'This invoice seems to be recorded already: {code}.',
    'assistant.notice.file': 'This file is already attached to {code}.',
    'assistant.notice.see': 'See {code}',
    'assistant.notice.date': 'The date read, {date}, is in the future. Today’s date replaces it.',
    'assistant.notice.currency':
      'The prices were given in {currency}. Sales are recorded in dinars: convert them.',
    'assistant.notice.centimes':
      'An amount was said in millions or billions. If it is in centimes, correct it: one million centimes is 10,000 DA.',

    'assistant.notUnderstood':
      'No operation was recognised. Say what you bought, sold or paid, with the amount.',
    'assistant.mayNotRecord': 'Your role does not allow you to record this operation.',
    'assistant.mayNotSee': 'Your role does not give access to this figure.',
    'assistant.whichCustomer': 'Which customer is it?',
    'assistant.whichProduct': 'Which product is it?',
    'assistant.whichTrip': 'Which trip is it?',
    'assistant.seeDetails': 'See details',
    'assistant.balance': 'Still to pay',
    'assistant.lastSale': 'Last sale on {date}',
    'assistant.lastCost': 'Landed cost of the latest arrival',
    'assistant.profit': 'Result',
    'assistant.period': 'From {date} to {label}',

    'permission.group.assistant': 'Assistant',
    'permission.use_ai_extraction': 'Fill in an operation from a sentence or a photo',
    'permission.use_voice_assistant': 'Dictate an operation',
    'permission.view_ai_usage': 'See how much the assistant is used',

    'admin.assistant': 'Assistant',
    'admin.assistantState': 'State',
    'admin.assistantReady': 'Key provided',
    'admin.assistantNoKey': 'No valid key: the assistant is unavailable',
    'admin.assistantMonth': 'Tokens used this month, all workspaces',
    'admin.assistantDay': 'Requests in the last 24 hours',
    'admin.assistantFailed':
      '{count, plural, one {# without an answer} other {# without an answer}}',
    'admin.assistantError': 'Last error from the service',
    'admin.usage.ai_tokens': 'Assistant tokens this month',
    'admin.aiEnabled': 'Assistant available',
    'admin.aiEnabledHint':
      'Turning it off stops it for every workspace, for example if its cost gets out of hand. Entry by hand goes on.',
  },
  {
    'module.assistant': 'المساعد',
    'error.assistantUnavailable': 'لم يجب المساعد. أعد المحاولة بعد لحظات، أو أدخل العملية بنفسك.',
    'error.assistantQuota': 'نفدت الحصة الشهرية للمساعد. يبقى الإدخال اليدوي ممكنًا.',
    'error.featureNotInPlan': 'عرضك لا يشمل هذه الوظيفة.',

    'assistant.subtitle': 'قل العملية أو صوّرها: تُفتح استمارتها معبأة. لا يُسجَّل أي شيء بدونك.',
    'assistant.unavailable': 'المساعد غير متاح حاليًا. بقية التطبيق تعمل كالمعتاد.',
    'assistant.notInPlan': 'عرضك لا يشمل المساعد.',
    'assistant.voiceNotInPlan':
      'عرضك لا يشمل زر الإملاء. ميكروفون لوحة مفاتيح هاتفك يقوم بالعمل نفسه في خانة النص.',
    'assistant.photoNotInPlan': 'عرضك لا يشمل قراءة الصور.',
    'assistant.privacy':
      'تُرسل جملتك أو صورتك إلى {name} لقراءتها. لا يُرسل زبائنك ولا موردوك ولا منتجاتك ولا مبالغك المسجلة.',
    'assistant.privacyVoice': 'يستعمل زر الإملاء متصفحك، وقد ينقل الصوت إلى ناشره.',
    'assistant.manual': 'الإدخال اليدوي',

    'assistant.text': 'صف العملية، أو اطرح سؤالًا',
    'assistant.examples': 'مثلًا:',
    'assistant.example.purchase': 'شريت 10 كرطونات ساعات بـ 2.50 أورو للحبة من عند Saatçi',
    'assistant.example.expense': 'البارح، طاكسي للمطار، 45 أورو',
    'assistant.example.sale': 'كريم أخذ 5 ساعات بـ 2500 دينار، يخلص الجمعة',
    'assistant.example.question': 'كم يدين لي كريم؟',
    'assistant.textRequired': 'اكتب بضع كلمات على الأقل.',
    'assistant.prepare': 'تحضير',
    'assistant.reading': 'جارٍ القراءة. قد يستغرق ذلك دقيقة.',

    'assistant.mic': 'إملاء',
    'assistant.stopMic': 'إنهاء',
    'assistant.listening': 'تكلم. يتوقف الإملاء عندما تسكت.',
    'assistant.spokenLanguage': 'لغة الكلام',
    'assistant.micUnsupported':
      'هذا المتصفح لا يوفر الإملاء. استعمل ميكروفون لوحة مفاتيح هاتفك، أو Chrome.',
    'assistant.micBlocked': 'الميكروفون محظور. اسمح به لهذا الموقع في إعدادات المتصفح.',
    'assistant.micMissing': 'لم يُعثر على ميكروفون.',
    'assistant.micSilent': 'لم يُسمع شيء. أعد المحاولة بالقرب من الميكروفون.',
    'assistant.micOffline': 'يحتاج الإملاء إلى اتصال بالإنترنت.',
    'assistant.micFailed': 'لم يعمل الإملاء. اكتب الجملة، أو أعد المحاولة.',

    'assistant.document': 'صورة أو PDF',
    'assistant.documentHint':
      '{count, plural, one {صفحة واحدة على الأكثر} two {صفحتان على الأكثر} few {# صفحات على الأكثر} other {# صفحة على الأكثر}}. ضع الورقة منبسطة في ضوء جيد.',
    'assistant.documentKind': 'نوع المستند',
    'assistant.document.purchase': 'فاتورة شراء سلعة',
    'assistant.document.expense': 'وصل أو فاتورة مصروف',
    'assistant.chooseFile': 'التقاط صورة أو اختيارها',
    'assistant.otherFile': 'اختيار صورة أخرى',
    'assistant.unreadable':
      'تعذر فتح هذا الملف. اختر صورة JPG أو PNG أو WebP، أو ملف PDF بدون كلمة مرور.',
    'assistant.skippedPages':
      '{count, plural, one {لن تُقرأ صفحة واحدة من هذا المستند} two {لن تُقرأ صفحتان من هذا المستند} few {لن تُقرأ # صفحات من هذا المستند} other {لن تُقرأ # صفحة من هذا المستند}}. أضف ما ينقص بنفسك.',
    'assistant.pages': 'المستند المراد قراءته',
    'assistant.page': 'الصفحة {number}',
    'assistant.openPage': 'تكبير الصفحة {number}',

    'assistant.usage': 'الاستعمال هذا الشهر',
    'assistant.usageShare': 'استُعمل {rate} % من الحصة الشهرية',
    'assistant.usageNone': 'لم يستعمل أحد المساعد هذا الشهر.',
    'assistant.usageHint':
      '{number} وحدة نص من {total}. وحدة النص جزء صغير من نص أو صورة تقرؤه الخدمة أو تكتبه.',
    'assistant.requests':
      '{count, plural, one {طلب واحد} two {طلبان} few {# طلبات} other {# طلبًا}}',
    'assistant.requestsFailed':
      '{count, plural, one {واحد بلا جواب} two {اثنان بلا جواب} other {# بلا جواب}}',

    'assistant.prepared': 'عبّأها المساعد',
    'assistant.checkAll': 'لم يُسجَّل أي شيء بعد. قد يخطئ المساعد: تحقق من كل خانة قبل التسجيل.',
    'assistant.editText': 'تصحيح الجملة وإعادة المحاولة',
    'assistant.notAttached': 'سُجلت العملية، لكن تعذر إرفاق المستند بها. أضفه من صفحتها.',
    'assistant.heard': 'المذكور: «{name}»',
    'assistant.whichOne': '«{name}»: أي بطاقة هي المقصودة؟',
    'assistant.noneLike': 'لا توجد بطاقة تشبه «{name}».',
    'assistant.candidates': 'البطاقات الممكنة',
    'assistant.create': 'إنشاء «{name}»',
    'product.contentOf': 'محتوى وحدة «{name}» ({unit})',
    'product.completeLater': 'تُستكمل بقية بطاقته لاحقًا.',

    'assistant.notice.unit': '{name} ليس له تغليف «{unit}»: اختر الوحدة، وتحقق من الكمية والسعر.',
    'assistant.notice.packaging':
      '{name}: ذُكرت {number} قطعة لكل {unit}، وفي بطاقة المنتج {total}. يُعتمد ما في البطاقة في الحساب.',
    'assistant.notice.total':
      'المجموع المذكور {total}، لكن مجموع الأسطر {amount}. ربما قُرئ أحد الأسطر خطأ.',
    'assistant.notice.duplicate': 'يبدو أن هذه الفاتورة مسجلة من قبل: {code}.',
    'assistant.notice.file': 'هذا الملف مرفق من قبل بـ {code}.',
    'assistant.notice.see': 'عرض {code}',
    'assistant.notice.date': 'التاريخ المقروء، {date}، في المستقبل. عُوّض بتاريخ اليوم.',
    'assistant.notice.currency': 'ذُكرت الأسعار بـ {currency}. تُسجَّل المبيعات بالدينار: حوّلها.',
    'assistant.notice.centimes':
      'ذُكر مبلغ بالملايين أو الملايير. إن كان بالسنتيم فصححه: مليون سنتيم يساوي 10000 دج.',

    'assistant.notUnderstood':
      'لم يُتعرف على أي عملية. اذكر ما اشتريته أو بعته أو دفعته، مع المبلغ.',
    'assistant.mayNotRecord': 'دورك لا يسمح بتسجيل هذه العملية.',
    'assistant.mayNotSee': 'دورك لا يتيح الاطلاع على هذا الرقم.',
    'assistant.whichCustomer': 'من هو الزبون المقصود؟',
    'assistant.whichProduct': 'ما هو المنتج المقصود؟',
    'assistant.whichTrip': 'ما هي السفرة المقصودة؟',
    'assistant.seeDetails': 'عرض التفاصيل',
    'assistant.balance': 'الباقي للدفع',
    'assistant.lastSale': 'آخر بيع في {date}',
    'assistant.lastCost': 'تكلفة آخر وصول للسلعة',
    'assistant.profit': 'النتيجة',
    'assistant.period': 'من {date} إلى {label}',

    'permission.group.assistant': 'المساعد',
    'permission.use_ai_extraction': 'تعبئة عملية انطلاقًا من جملة أو صورة',
    'permission.use_voice_assistant': 'إملاء عملية',
    'permission.view_ai_usage': 'الاطلاع على استعمال المساعد',

    'admin.assistant': 'المساعد',
    'admin.assistantState': 'الحالة',
    'admin.assistantReady': 'المفتاح مُدخل',
    'admin.assistantNoKey': 'لا يوجد مفتاح صالح: المساعد غير متاح',
    'admin.assistantMonth': 'وحدات النص المستهلكة هذا الشهر في كل المساحات',
    'admin.assistantDay': 'طلبات آخر 24 ساعة',
    'admin.assistantFailed':
      '{count, plural, one {واحد بلا جواب} two {اثنان بلا جواب} other {# بلا جواب}}',
    'admin.assistantError': 'آخر خطأ من الخدمة',
    'admin.usage.ai_tokens': 'وحدات نص المساعد هذا الشهر',
    'admin.aiEnabled': 'المساعد متاح',
    'admin.aiEnabledHint':
      'إيقافه يعطله في كل المساحات، مثلًا إذا ارتفعت تكلفته. يستمر الإدخال اليدوي.',
  }
);
