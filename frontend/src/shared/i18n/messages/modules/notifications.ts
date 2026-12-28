import { translations } from '../translations';

/** Notifications d'un membre, ses choix, et relance d'un client par le commerçant. */
export const notifications = translations(
  {
    'module.notifications': 'Notifications',
    'notice.subtitle': 'Ce qui demande votre attention, selon votre rôle dans cet espace.',
    'notice.list': 'Reçues',
    'notice.choices': 'Mes choix',
    'notice.unread':
      '{count, plural, one {# notification non lue} other {# notifications non lues}}',
    'notice.unreadOnly': 'Non lues seulement',
    'notice.readAll': 'Tout marquer comme lu',
    'notice.isNew': 'Non lue',
    'notice.empty': 'Aucune notification',
    'notice.allRead': 'Tout est lu',
    'notice.emptyHint':
      'Dépenses à approuver, retards de paiement ou de livraison et stock bas s’affichent ici.',

    'notice.expense_submitted': '{name} a saisi une dépense à approuver : {code}, {amount}.',
    'notice.expense_decided.approved': '{name} a approuvé votre dépense {code} ({amount}).',
    'notice.expense_decided.rejected':
      '{name} a refusé votre dépense {code} ({amount}). Motif : {label}',
    'notice.expense_decided.cancelled':
      '{name} a annulé votre dépense {code} ({amount}). Motif : {label}',
    'notice.late_customers':
      '{count, plural, one {# vente dont l’échéance est passée} other {# ventes dont l’échéance est passée}}, {amount} à encaisser : {label}',
    'notice.late_purchases':
      '{count, plural, one {# achat attendu n’est pas encore reçu} other {# achats attendus ne sont pas encore reçus}} : {label}',
    'notice.low_stock':
      '{count, plural, one {# produit au seuil d’alerte ou en dessous} other {# produits au seuil d’alerte ou en dessous}} : {label}',
    'notice.member_joined': '{name} a rejoint votre équipe. Rôle : {label}.',
    'notice.support_requested': 'Le support demande à consulter votre espace. Motif : {label}',
    'notice.subscription.trial_ending': 'Votre essai se termine le {date}.',
    'notice.subscription.trial_ended':
      'Votre essai est terminé : l’espace est en lecture seule jusqu’au choix d’une offre.',
    'notice.subscription.ending': 'Votre abonnement {plan} se termine le {date}.',
    'notice.subscription.past_due':
      'Votre abonnement est arrivé à son terme sans paiement. Réglez-le pour continuer à enregistrer.',
    'notice.subscription.payment_approved': 'Paiement validé : offre {plan} jusqu’au {date}.',
    'notice.subscription.payment_rejected': 'Paiement refusé. Motif : {label}',

    'notice.choicesHint':
      'Dans l’application, une notification arrive aussitôt. Par e-mail, tout est réuni en un seul message par jour, à partir de 8 h, envoyé à {email}. Seule une commande en ligne à traiter part tout de suite.',
    'notice.event': 'Être prévenu de',
    'notice.channel.app': 'Application',
    'notice.channel.email': 'E-mail',
    'notice.ownEmail': 'Le propriétaire reçoit déjà un e-mail pour chaque événement.',
    'notice.event.expense_submitted': 'Une dépense à approuver',
    'notice.event.expense_decided': 'La décision sur une dépense que j’ai saisie',
    'notice.event.late_customers': 'Les ventes en retard de paiement',
    'notice.event.late_purchases': 'Les achats attendus et pas encore reçus',
    'notice.event.low_stock': 'Les produits au seuil d’alerte',
    'notice.event.member_joined': 'L’arrivée d’un membre dans l’équipe',
    'notice.event.support_requested': 'Une demande d’accès du support',
    'notice.event.subscription': 'L’abonnement et ses paiements',

    'purchase.status.late': 'En retard',

    'reminder.open': 'Relancer',
    'reminder.of': 'Relancer {name}',
    'reminder.whatsapp': 'Par WhatsApp',
    'reminder.sms': 'Par SMS',
    'reminder.email': 'Par e-mail',
    'reminder.note': 'Le message s’ouvre déjà rédigé. Rien ne part sans vous.',
    'reminder.subject': 'Solde à régler · {workspace}',
    'reminder.text':
      'Bonjour {name}, sauf erreur de notre part, il reste {amount} à régler sur vos achats chez {workspace}. Merci de nous dire quand vous pourrez passer.',
  },
  {
    'module.notifications': 'Notifications',
    'notice.subtitle': 'What needs your attention, according to your role in this workspace.',
    'notice.list': 'Received',
    'notice.choices': 'My choices',
    'notice.unread': '{count, plural, one {# unread notification} other {# unread notifications}}',
    'notice.unreadOnly': 'Unread only',
    'notice.readAll': 'Mark all as read',
    'notice.isNew': 'Unread',
    'notice.empty': 'No notifications',
    'notice.allRead': 'Everything is read',
    'notice.emptyHint':
      'Expenses to approve, late payments or deliveries and low stock appear here.',

    'notice.expense_submitted': '{name} entered an expense to approve: {code}, {amount}.',
    'notice.expense_decided.approved': '{name} approved your expense {code} ({amount}).',
    'notice.expense_decided.rejected':
      '{name} rejected your expense {code} ({amount}). Reason: {label}',
    'notice.expense_decided.cancelled':
      '{name} cancelled your expense {code} ({amount}). Reason: {label}',
    'notice.late_customers':
      '{count, plural, one {# sale past its due date} other {# sales past their due date}}, {amount} to collect: {label}',
    'notice.late_purchases':
      '{count, plural, one {# expected purchase has not arrived yet} other {# expected purchases have not arrived yet}}: {label}',
    'notice.low_stock':
      '{count, plural, one {# product at or below its alert level} other {# products at or below their alert level}}: {label}',
    'notice.member_joined': '{name} joined your team. Role: {label}.',
    'notice.support_requested': 'Support asks to view your workspace. Reason: {label}',
    'notice.subscription.trial_ending': 'Your trial ends on {date}.',
    'notice.subscription.trial_ended':
      'Your trial is over: the workspace is read-only until you choose a plan.',
    'notice.subscription.ending': 'Your {plan} subscription ends on {date}.',
    'notice.subscription.past_due':
      'Your subscription ended without a payment. Pay it to keep recording.',
    'notice.subscription.payment_approved': 'Payment approved: {plan} plan until {date}.',
    'notice.subscription.payment_rejected': 'Payment rejected. Reason: {label}',

    'notice.choicesHint':
      'In the app, a notification arrives right away. By email, everything is gathered in a single message per day, from 8 am, sent to {email}. Only an online order to answer is emailed straight away.',
    'notice.event': 'Notify me about',
    'notice.channel.app': 'App',
    'notice.channel.email': 'Email',
    'notice.ownEmail': 'The owner already receives an email for each event.',
    'notice.event.expense_submitted': 'An expense to approve',
    'notice.event.expense_decided': 'The decision on an expense I entered',
    'notice.event.late_customers': 'Sales with late payment',
    'notice.event.late_purchases': 'Purchases expected and not received yet',
    'notice.event.low_stock': 'Products at their alert level',
    'notice.event.member_joined': 'A new member in the team',
    'notice.event.support_requested': 'An access request from support',
    'notice.event.subscription': 'The subscription and its payments',

    'purchase.status.late': 'Late',

    'reminder.open': 'Remind',
    'reminder.of': 'Remind {name}',
    'reminder.whatsapp': 'By WhatsApp',
    'reminder.sms': 'By SMS',
    'reminder.email': 'By email',
    'reminder.note': 'The message opens already written. Nothing is sent without you.',
    'reminder.subject': 'Balance due · {workspace}',
    'reminder.text':
      'Hello {name}, unless we are mistaken, {amount} remains to be paid on your purchases at {workspace}. Please let us know when you can settle it.',
  },
  {
    'module.notifications': 'الإشعارات',
    'notice.subtitle': 'ما يحتاج إلى انتباهك، حسب دورك في مساحة العمل هذه.',
    'notice.list': 'المستلمة',
    'notice.choices': 'اختياراتي',
    'notice.unread':
      '{count, plural, one {إشعار واحد غير مقروء} two {إشعاران غير مقروءين} few {# إشعارات غير مقروءة} other {# إشعارا غير مقروء}}',
    'notice.unreadOnly': 'غير المقروءة فقط',
    'notice.readAll': 'تحديد الكل كمقروء',
    'notice.isNew': 'غير مقروء',
    'notice.empty': 'لا توجد إشعارات',
    'notice.allRead': 'كل شيء مقروء',
    'notice.emptyHint':
      'تظهر هنا المصاريف التي تنتظر الموافقة، وتأخر الدفع أو الاستلام، والمخزون المنخفض.',

    'notice.expense_submitted': 'أدخل {name} مصروفا ينتظر الموافقة: {code}، {amount}.',
    'notice.expense_decided.approved': 'وافق {name} على مصروفك {code} ({amount}).',
    'notice.expense_decided.rejected': 'رفض {name} مصروفك {code} ({amount}). السبب: {label}',
    'notice.expense_decided.cancelled': 'ألغى {name} مصروفك {code} ({amount}). السبب: {label}',
    'notice.late_customers':
      '{count, plural, one {عملية بيع واحدة تجاوزت أجلها} two {عمليتا بيع تجاوزتا أجلهما} few {# عمليات بيع تجاوزت أجلها} other {# عملية بيع تجاوزت أجلها}}، {amount} للتحصيل: {label}',
    'notice.late_purchases':
      '{count, plural, one {عملية شراء واحدة منتظرة لم تُستلم بعد} two {عمليتا شراء منتظرتان لم تُستلما بعد} few {# عمليات شراء منتظرة لم تُستلم بعد} other {# عملية شراء منتظرة لم تُستلم بعد}}: {label}',
    'notice.low_stock':
      '{count, plural, one {منتج واحد عند حد التنبيه أو دونه} two {منتجان عند حد التنبيه أو دونه} few {# منتجات عند حد التنبيه أو دونه} other {# منتجا عند حد التنبيه أو دونه}}: {label}',
    'notice.member_joined': 'انضم {name} إلى فريقك. الدور: {label}.',
    'notice.support_requested': 'يطلب الدعم الاطلاع على مساحة عملك. السبب: {label}',
    'notice.subscription.trial_ending': 'تنتهي فترتك التجريبية في {date}.',
    'notice.subscription.trial_ended':
      'انتهت فترتك التجريبية: مساحة العمل للقراءة فقط إلى حين اختيار عرض.',
    'notice.subscription.ending': 'ينتهي اشتراكك {plan} في {date}.',
    'notice.subscription.past_due': 'انتهى اشتراكك دون دفع. سدّده لمواصلة التسجيل.',
    'notice.subscription.payment_approved': 'تم تأكيد الدفع: عرض {plan} إلى غاية {date}.',
    'notice.subscription.payment_rejected': 'رُفض الدفع. السبب: {label}',

    'notice.choicesHint':
      'في التطبيق يصل الإشعار فورا. وبالبريد الإلكتروني يُجمع كل شيء في رسالة واحدة يوميا، ابتداء من الساعة 8، تُرسل إلى {email}. وحده الطلب من الإنترنت الذي ينتظر الرد يُرسل فورا.',
    'notice.event': 'أريد إشعاري بـ',
    'notice.channel.app': 'التطبيق',
    'notice.channel.email': 'البريد',
    'notice.ownEmail': 'يتلقى المالك بريدا إلكترونيا عن كل حدث.',
    'notice.event.expense_submitted': 'مصروف ينتظر الموافقة',
    'notice.event.expense_decided': 'القرار بشأن مصروف أدخلته',
    'notice.event.late_customers': 'المبيعات المتأخرة في الدفع',
    'notice.event.late_purchases': 'المشتريات المنتظرة التي لم تُستلم بعد',
    'notice.event.low_stock': 'المنتجات عند حد التنبيه',
    'notice.event.member_joined': 'انضمام عضو إلى الفريق',
    'notice.event.support_requested': 'طلب اطلاع من الدعم',
    'notice.event.subscription': 'الاشتراك ومدفوعاته',

    'purchase.status.late': 'متأخر',

    'reminder.open': 'تذكير',
    'reminder.of': 'تذكير {name}',
    'reminder.whatsapp': 'عبر واتساب',
    'reminder.sms': 'برسالة نصية',
    'reminder.email': 'بالبريد الإلكتروني',
    'reminder.note': 'تُفتح الرسالة مكتوبة. لا يُرسل شيء دونك.',
    'reminder.subject': 'رصيد مستحق · {workspace}',
    'reminder.text':
      'السلام عليكم {name}، ما لم نكن مخطئين، بقي {amount} للدفع من مشترياتك لدى {workspace}. نرجو إعلامنا متى يمكنك التسديد.',
  }
);
