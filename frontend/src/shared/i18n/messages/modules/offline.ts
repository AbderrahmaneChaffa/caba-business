import { translations } from '../translations';

/** Saisie sans connexion : état de l'appareil, saisies à envoyer, conflits. */
export const offline = translations(
  {
    'module.offline': 'Hors connexion',
    'offline.subtitle':
      'Achats et dépenses saisis sans connexion attendent sur cet appareil, puis partent d’eux-mêmes.',
    'offline.banner': 'Hors connexion.',
    'offline.bannerHint': 'Vous pouvez saisir un achat ou une dépense.',
    'offline.waiting': '{count, plural, one {# saisie à envoyer} other {# saisies à envoyer}}',
    'offline.blocked':
      '{count, plural, one {# saisie attend votre décision} other {# saisies attendent votre décision}}',
    'offline.open': 'Voir',
    'offline.needsNetwork':
      'Cette page a besoin d’une connexion. Elle s’affichera dès que le réseau reviendra.',
    'offline.neverKept':
      'Ces informations ne sont pas sur cet appareil. Elles s’afficheront dès qu’une connexion sera disponible.',

    'offline.ready': 'Cet appareil est prêt. Listes gardées le {date}.',
    'offline.preparing': 'Préparation de cet appareil…',
    'offline.notReady':
      'Les listes nécessaires à la saisie ne sont pas encore sur cet appareil. Restez connecté quelques secondes.',
    'offline.needsRemember':
      'Sans connexion, cet appareil ne pourra pas rouvrir votre espace. Pour cela, déconnectez-vous puis reconnectez-vous en cochant « Se souvenir de moi sur cet appareil », s’il est bien à vous.',
    'offline.whatIsKept':
      'Sont gardés : fournisseurs, voyages, catégories, devises, et vos {count} produits les plus récents. Rien d’autre, et tout s’efface à la déconnexion.',

    'offline.toSend': 'À envoyer',
    'offline.nothing': 'Rien à envoyer',
    'offline.nothingHint':
      'Tout ce que vous avez saisi est enregistré. Sans connexion, vos achats et dépenses apparaîtront ici.',
    'offline.sendNow': 'Envoyer maintenant',
    'offline.sentLately': 'Envoyées depuis une semaine',
    'offline.kind.purchase': 'Achat',
    'offline.kind.expense': 'Dépense',
    'offline.state.waiting': 'En attente',
    'offline.state.refused': 'À corriger',
    'offline.state.conflict': 'Déjà enregistrée',
    'offline.state.sent': 'Enregistrée',
    'offline.inWorkspace': 'Espace : {workspace}',
    'offline.refusedBecause': 'Le serveur l’a refusée : {label}',
    'offline.workspaceLeft': 'Vous n’avez plus accès à cet espace.',
    'offline.correct': 'Corriger',
    'offline.filesWaiting':
      '{count, plural, one {# fichier reste à joindre} other {# fichiers restent à joindre}}.',
    'offline.fileRefused': 'Enregistrée, mais un fichier n’a pas été joint : {label}',
    'offline.deleteHint': 'Cette saisie n’existe que sur cet appareil. Supprimée, elle est perdue.',

    'offline.kept': 'Gardée sur cet appareil. Elle partira dès que la connexion reviendra.',
    'offline.storageRefused':
      'Pas de connexion, et ce navigateur refuse de garder la saisie. Ne fermez pas cette page et réessayez.',
    'offline.sentCount':
      '{count, plural, one {# saisie enregistrée} other {# saisies enregistrées}} sur le serveur.',
    'offline.blockedCount':
      '{count, plural, one {# saisie n’a pas pu être enregistrée} other {# saisies n’ont pas pu être enregistrées}}. Voir « Hors connexion ».',
    'offline.rate':
      'Sans connexion, le taux connu à cette date sera appliqué à l’envoi. Vous pouvez aussi le saisir.',
    'offline.allocation':
      'Sans connexion, la répartition habituelle de la catégorie sera appliquée à l’envoi.',

    'offline.conflictText':
      'Le premier envoi avait réussi sans que la réponse vous parvienne. {code} est donc déjà enregistrée, avec un contenu différent. C’est elle qui compte.',
    'offline.conflictSame': 'Aucune différence visible : vous pouvez effacer cette copie.',
    'offline.conflictDeleted':
      '{code} avait bien été enregistrée, puis a été supprimée de votre espace.',
    'offline.line': 'Ligne',
    'common.yes': 'Oui',
    'common.no': 'Non',
    'offline.field': 'Information',
    'offline.onServer': 'Enregistré',
    'offline.onDevice': 'Sur cet appareil',
    'offline.keepServer': 'Garder celle du serveur',
    'offline.keepBoth': 'Enregistrer aussi la mienne',
    'offline.openRecord': 'Ouvrir {code}',

    'offline.install': 'Installer l’application',
    'offline.installHint':
      'Installée, l’application s’ouvre depuis l’écran d’accueil, même sans connexion. Sur iPhone : bouton Partager, puis « Sur l’écran d’accueil ». Ailleurs : menu du navigateur, puis « Installer ».',
    'offline.logoutTitle': 'Vous déconnecter ?',
    'offline.logoutWarning':
      '{count, plural, one {Une saisie n’est pas encore envoyée} other {# saisies ne sont pas encore envoyées}}. Elles restent sur cet appareil et partiront à votre prochaine connexion avec ce compte.',
    'error.alreadyRecorded':
      'Un premier envoi avait déjà été enregistré avec d’autres valeurs. Rouvrez la fiche avant de recommencer, pour ne pas compter deux fois la même opération.',
  },
  {
    'module.offline': 'Offline',
    'offline.subtitle':
      'Purchases and expenses entered without a connection wait on this device, then send themselves.',
    'offline.banner': 'You are offline.',
    'offline.bannerHint': 'You can still enter a purchase or an expense.',
    'offline.waiting': '{count, plural, one {# entry to send} other {# entries to send}}',
    'offline.blocked':
      '{count, plural, one {# entry needs your decision} other {# entries need your decision}}',
    'offline.open': 'View',
    'offline.needsNetwork':
      'This page needs a connection. It will appear as soon as the network is back.',
    'offline.neverKept':
      'This information is not on this device. It will appear as soon as a connection is available.',

    'offline.ready': 'This device is ready. Lists kept on {date}.',
    'offline.preparing': 'Preparing this device…',
    'offline.notReady':
      'The lists needed for data entry are not on this device yet. Stay connected for a few seconds.',
    'offline.needsRemember':
      'Without a connection, this device cannot reopen your workspace. To allow it, log out then log in again with “Remember me on this device” ticked, if the device is yours.',
    'offline.whatIsKept':
      'Kept here: suppliers, trips, categories, currencies, and your {count} most recent products. Nothing else, and everything is erased when you log out.',

    'offline.toSend': 'To send',
    'offline.nothing': 'Nothing to send',
    'offline.nothingHint':
      'Everything you entered is saved. Without a connection, your purchases and expenses will appear here.',
    'offline.sendNow': 'Send now',
    'offline.sentLately': 'Sent in the last week',
    'offline.kind.purchase': 'Purchase',
    'offline.kind.expense': 'Expense',
    'offline.state.waiting': 'Waiting',
    'offline.state.refused': 'To correct',
    'offline.state.conflict': 'Already saved',
    'offline.state.sent': 'Saved',
    'offline.inWorkspace': 'Workspace: {workspace}',
    'offline.refusedBecause': 'The server refused it: {label}',
    'offline.workspaceLeft': 'You no longer have access to this workspace.',
    'offline.correct': 'Correct',
    'offline.filesWaiting':
      '{count, plural, one {# file still to attach} other {# files still to attach}}.',
    'offline.fileRefused': 'Saved, but a file was not attached: {label}',
    'offline.deleteHint': 'This entry only exists on this device. Once deleted, it is lost.',

    'offline.kept': 'Kept on this device. It will be sent as soon as the connection is back.',
    'offline.storageRefused':
      'No connection, and this browser refuses to keep the entry. Do not close this page, and try again.',
    'offline.sentCount':
      '{count, plural, one {# entry saved} other {# entries saved}} on the server.',
    'offline.blockedCount':
      '{count, plural, one {# entry could not be saved} other {# entries could not be saved}}. See “Offline”.',
    'offline.rate':
      'Without a connection, the rate known on this date will be applied when sending. You can also enter it.',
    'offline.allocation':
      'Without a connection, the usual allocation of this category will be applied when sending.',

    'offline.conflictText':
      'The first sending had succeeded, but its answer never reached you. {code} is therefore already saved, with different content. It is the one that counts.',
    'offline.conflictSame': 'No visible difference: you can erase this copy.',
    'offline.conflictDeleted': '{code} had been saved, then was deleted from your workspace.',
    'offline.line': 'Line',
    'common.yes': 'Yes',
    'common.no': 'No',
    'offline.field': 'Information',
    'offline.onServer': 'Saved',
    'offline.onDevice': 'On this device',
    'offline.keepServer': 'Keep the saved one',
    'offline.keepBoth': 'Save mine as well',
    'offline.openRecord': 'Open {code}',

    'offline.install': 'Install the app',
    'offline.installHint':
      'Once installed, the app opens from the home screen, even without a connection. On iPhone: Share button, then “Add to Home Screen”. Elsewhere: browser menu, then “Install”.',
    'offline.logoutTitle': 'Log out?',
    'offline.logoutWarning':
      '{count, plural, one {One entry has not been sent yet} other {# entries have not been sent yet}}. They stay on this device and will be sent the next time you log in with this account.',
    'error.alreadyRecorded':
      'A first sending had already been saved with other values. Open the record again before retrying, so that the same operation is not counted twice.',
  },
  {
    'module.offline': 'دون اتصال',
    'offline.subtitle':
      'المشتريات والمصاريف المدخلة دون اتصال تنتظر على هذا الجهاز، ثم تُرسل تلقائيا.',
    'offline.banner': 'أنت دون اتصال.',
    'offline.bannerHint': 'يمكنك إدخال عملية شراء أو مصروف.',
    'offline.waiting':
      '{count, plural, one {إدخال واحد للإرسال} two {إدخالان للإرسال} few {# إدخالات للإرسال} other {# إدخالا للإرسال}}',
    'offline.blocked':
      '{count, plural, one {إدخال واحد ينتظر قرارك} two {إدخالان ينتظران قرارك} few {# إدخالات تنتظر قرارك} other {# إدخالا ينتظر قرارك}}',
    'offline.open': 'عرض',
    'offline.needsNetwork': 'تحتاج هذه الصفحة إلى اتصال. ستظهر فور عودة الشبكة.',
    'offline.neverKept': 'هذه المعلومات ليست على هذا الجهاز. ستظهر فور توفر الاتصال.',

    'offline.ready': 'هذا الجهاز جاهز. حُفظت القوائم في {date}.',
    'offline.preparing': 'جارٍ تجهيز هذا الجهاز…',
    'offline.notReady': 'القوائم اللازمة للإدخال ليست على هذا الجهاز بعد. ابق متصلا بضع ثوان.',
    'offline.needsRemember':
      'دون اتصال، لن يتمكن هذا الجهاز من فتح مساحتك من جديد. للسماح بذلك، سجّل الخروج ثم الدخول مع تحديد «تذكرني على هذا الجهاز»، إن كان الجهاز لك.',
    'offline.whatIsKept':
      'يُحفظ هنا: الموردون والسفرات والفئات والعملات وأحدث {count} منتج. لا شيء غير ذلك، ويُمحى كل شيء عند تسجيل الخروج.',

    'offline.toSend': 'للإرسال',
    'offline.nothing': 'لا شيء للإرسال',
    'offline.nothingHint': 'كل ما أدخلته محفوظ. دون اتصال، ستظهر مشترياتك ومصاريفك هنا.',
    'offline.sendNow': 'الإرسال الآن',
    'offline.sentLately': 'أُرسلت خلال الأسبوع الأخير',
    'offline.kind.purchase': 'شراء',
    'offline.kind.expense': 'مصروف',
    'offline.state.waiting': 'في الانتظار',
    'offline.state.refused': 'للتصحيح',
    'offline.state.conflict': 'محفوظة من قبل',
    'offline.state.sent': 'محفوظة',
    'offline.inWorkspace': 'مساحة العمل: {workspace}',
    'offline.refusedBecause': 'رفضها الخادم: {label}',
    'offline.workspaceLeft': 'لم يعد لديك وصول إلى مساحة العمل هذه.',
    'offline.correct': 'تصحيح',
    'offline.filesWaiting':
      '{count, plural, one {بقي ملف واحد للإرفاق} two {بقي ملفان للإرفاق} few {بقيت # ملفات للإرفاق} other {بقي # ملفا للإرفاق}}.',
    'offline.fileRefused': 'حُفظت، لكن ملفا لم يُرفق: {label}',
    'offline.deleteHint': 'هذا الإدخال موجود على هذا الجهاز فقط. إذا حُذف فقد ضاع.',

    'offline.kept': 'حُفظت على هذا الجهاز. ستُرسل فور عودة الاتصال.',
    'offline.storageRefused':
      'لا يوجد اتصال، وهذا المتصفح يرفض حفظ الإدخال. لا تغلق هذه الصفحة وأعد المحاولة.',
    'offline.sentCount':
      '{count, plural, one {حُفظ إدخال واحد} two {حُفظ إدخالان} few {حُفظت # إدخالات} other {حُفظ # إدخالا}} على الخادم.',
    'offline.blockedCount':
      '{count, plural, one {تعذّر حفظ إدخال واحد} two {تعذّر حفظ إدخالين} few {تعذّر حفظ # إدخالات} other {تعذّر حفظ # إدخالا}}. انظر «دون اتصال».',
    'offline.rate': 'دون اتصال، يُطبَّق السعر المعروف في هذا التاريخ عند الإرسال. يمكنك أيضا إدخاله.',
    'offline.allocation': 'دون اتصال، يُطبَّق التوزيع المعتاد لهذه الفئة عند الإرسال.',

    'offline.conflictText':
      'نجح الإرسال الأول لكن الرد لم يصلك. لذلك {code} محفوظة من قبل بمحتوى مختلف، وهي المعتمدة.',
    'offline.conflictSame': 'لا فرق ظاهر: يمكنك محو هذه النسخة.',
    'offline.conflictDeleted': 'حُفظت {code} فعلا، ثم حُذفت من مساحة عملك.',
    'offline.line': 'السطر',
    'common.yes': 'نعم',
    'common.no': 'لا',
    'offline.field': 'المعلومة',
    'offline.onServer': 'المحفوظ',
    'offline.onDevice': 'على هذا الجهاز',
    'offline.keepServer': 'الاحتفاظ بالمحفوظة',
    'offline.keepBoth': 'حفظ نسختي أيضا',
    'offline.openRecord': 'فتح {code}',

    'offline.install': 'تثبيت التطبيق',
    'offline.installHint':
      'بعد التثبيت، يُفتح التطبيق من الشاشة الرئيسية حتى دون اتصال. على iPhone: زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية». على غيره: قائمة المتصفح، ثم «تثبيت».',
    'offline.logoutTitle': 'تسجيل الخروج؟',
    'offline.logoutWarning':
      '{count, plural, one {إدخال واحد لم يُرسل بعد} two {إدخالان لم يُرسلا بعد} few {# إدخالات لم تُرسل بعد} other {# إدخالا لم يُرسل بعد}}. تبقى على هذا الجهاز وتُرسل عند دخولك القادم بهذا الحساب.',
    'error.alreadyRecorded':
      'حُفظ إرسال أول من قبل بقيم أخرى. افتح البطاقة من جديد قبل الإعادة، حتى لا تُحتسب العملية نفسها مرتين.',
  }
);
