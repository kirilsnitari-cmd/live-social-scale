/**
 * Public legal copy for LiveSocial (EN + RU).
 *
 * ── SINGLE CONFIGURATION POINT ───────────────────────────────────────────────
 * The legal operator identity is NOT yet established. Everything that depends
 * on it lives in the two constants below. Replace them once the legal entity,
 * registered address and official contact address are confirmed — no other file
 * needs to change.
 *
 * LEGAL_OPERATOR_NAME:   currently a safe generic label, not an invented entity.
 * LEGAL_CONTACT_EMAIL:   support mailbox on the project's own domain.
 * GOVERNING_LAW section: intentionally generic (see `terms` → "Applicable law").
 * ─────────────────────────────────────────────────────────────────────────────
 */
import type { Locale } from "@/i18n";

export const LEGAL_OPERATOR_NAME = {
  en: "the LiveSocial team",
  ru: "команда LiveSocial",
} as const;

/** TODO(legal-entity): confirm the official contact mailbox. */
export const LEGAL_CONTACT_EMAIL = "support@livesocial.app";

export const LEGAL_LAST_UPDATED = {
  en: "2 September 2026",
  ru: "2 сентября 2026",
} as const;

export type LegalSection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
};

export type LegalDocument = {
  title: string;
  intro: string;
  sections: LegalSection[];
};

export type LegalDocKey = "privacy" | "terms" | "guidelines";

const privacyEn: LegalDocument = {
  title: "Privacy Policy",
  intro:
    "This policy explains what information LiveSocial handles, why, and what control you have over it. It describes how the product works today, during the Friend Beta.",
  sections: [
    {
      heading: "1. About LiveSocial",
      paragraphs: [
        "LiveSocial helps people discover other people, events, communities and places nearby, and arrange meetings in real life. The product is built around live intentions — what someone is up for right now — rather than followers.",
      ],
    },
    {
      heading: "2. Information you provide",
      paragraphs: ["Depending on how you use LiveSocial, this can include:"],
      bullets: [
        "account information such as your email address when you sign up",
        "profile details: display name, profile photo, short profile text and interests",
        "communities you create or join, and community announcements you publish",
        "events you create, host or respond to, including titles, descriptions, covers, times and places",
        "live intentions (your Live status), including the activity and note you choose to publish",
        "meeting proposals and coordination details you exchange with other participants",
        "reports or messages you send to us",
      ],
    },
    {
      heading: "3. Location information",
      paragraphs: [
        "LiveSocial requests your device location only when an action needs it — for example centring the map on you, publishing a live intention or proposing a meeting place. You can decline, and you can revoke the permission in your browser or device settings at any time.",
        "Your selected city or general area is used to show relevant events, communities and places.",
        "Public live discovery uses an approximate, privacy-preserving location. LiveSocial does not publish your exact coordinates to other users through public discovery.",
        "An exact meeting location becomes available only to the participants of that meeting, according to the permissions built into the product.",
        "Activity that belongs to a community follows that community's access rules: content limited to members is not shown in public or city-wide discovery.",
      ],
    },
    {
      heading: "4. Authentication",
      paragraphs: [
        "You can create an account with an email address and password, or sign in with Google. When you use Google Sign-In, the provider confirms your identity to us and shares basic account information such as your email address and, where available, your name and profile picture. LiveSocial never receives your Google password.",
      ],
    },
    {
      heading: "5. Notifications",
      paragraphs: [
        "LiveSocial shows in-app notifications about invitations, meetings, community and event activity. You can additionally enable optional push notifications on your device or browser. Push notifications are always opt-in and can be turned off in LiveSocial settings or in your device/browser permissions.",
      ],
    },
    {
      heading: "6. Technical information",
      paragraphs: ["To keep the service working and secure, we may process:"],
      bullets: [
        "basic browser and device information",
        "application and error logs",
        "security and diagnostic information such as failed sign-in attempts",
        "local storage on your device required for keeping you signed in, remembering preferences such as language and city, and keeping invite links working",
      ],
    },
    {
      heading: "7. How information is used",
      bullets: [
        "to provide and operate LiveSocial",
        "to power discovery of people, events, communities and places",
        "to help you propose and coordinate meetings",
        "to run community and event functionality, including access rules",
        "to send notifications you asked for",
        "to keep accounts, content and users safe",
        "to detect, investigate and prevent abuse",
        "to improve reliability and fix problems",
        "to comply with legal obligations",
      ],
    },
    {
      heading: "8. Sharing and visibility",
      paragraphs: [
        "What other people can see depends on the settings you choose for each piece of content:",
      ],
      bullets: [
        "public content can appear in city-wide discovery and on the map",
        "community content is visible according to that community's discoverability and access settings",
        "some communities and events are reachable only through a link you share",
        "invite-only or member-only content is limited to people who were admitted",
        "meeting details, including an agreed exact place, are shared with the participants of that meeting",
      ],
    },
    {
      heading: "9. Service providers",
      paragraphs: [
        "LiveSocial relies on third-party services in the following categories, which process data on our behalf and under our instructions:",
      ],
      bullets: [
        "hosting and backend infrastructure, including database and file storage",
        "authentication, including the sign-in provider you choose",
        "maps and geolocation services used to render the map and resolve places",
        "email delivery for account-related messages",
        "push notification delivery infrastructure",
        "diagnostics and error reporting",
      ],
    },
    {
      heading: "10. Data retention",
      paragraphs: [
        "We keep information for as long as it is needed to provide the service, to meet legal or security requirements, or until it is deleted. Content you remove is deleted or made inaccessible in the product; limited copies may persist for a short period in backups and logs.",
      ],
    },
    {
      heading: "11. Account and data deletion",
      paragraphs: [
        `You can ask us to delete your account and associated content by writing to ${LEGAL_CONTACT_EMAIL}. We will confirm the request and remove the data, except where we must keep it for legal or security reasons.`,
      ],
    },
    {
      heading: "12. Your privacy rights",
      paragraphs: [
        "Depending on where you live — for example in the EEA or the UK — you may have the right to:",
      ],
      bullets: [
        "access the personal data we hold about you",
        "correct inaccurate data",
        "request deletion",
        "restrict certain processing",
        "object to certain processing",
        "receive a copy of data you provided in a portable format",
        "withdraw consent where processing is based on consent, such as location access or push notifications",
      ],
    },
    {
      heading: "13. Children",
      paragraphs: [
        "LiveSocial is not intended for children. Age requirements are governed by applicable law and by our Terms of Service.",
      ],
    },
    {
      heading: "14. Security",
      paragraphs: [
        "We apply reasonable technical and organisational safeguards, including access controls at the database level, encrypted transport, restricted access to production systems and privacy-preserving handling of location data. No online service can be completely secure, so we cannot guarantee absolute security.",
      ],
    },
    {
      heading: "15. Changes to this policy",
      paragraphs: [
        "We may update this policy as LiveSocial evolves. Material changes will be reflected on this page with an updated date.",
      ],
    },
    {
      heading: "16. Contact",
      paragraphs: [
        `For privacy questions or requests, contact ${LEGAL_OPERATOR_NAME.en} at ${LEGAL_CONTACT_EMAIL}.`,
      ],
    },
  ],
};

const privacyRu: LegalDocument = {
  title: "Политика конфиденциальности",
  intro:
    "Этот документ объясняет, какие данные обрабатывает LiveSocial, зачем и как вы можете ими управлять. Он описывает то, как продукт работает сейчас, во время закрытой бета-версии.",
  sections: [
    {
      heading: "1. О LiveSocial",
      paragraphs: [
        "LiveSocial помогает находить людей, события, сообщества и места рядом и договариваться о встречах в реальной жизни. Продукт построен вокруг «живых намерений» — того, чем человек готов заняться прямо сейчас, — а не подписчиков.",
      ],
    },
    {
      heading: "2. Данные, которые вы предоставляете",
      paragraphs: ["В зависимости от того, как вы используете LiveSocial, это может быть:"],
      bullets: [
        "данные аккаунта, например email при регистрации",
        "профиль: имя, фото, короткое описание и интересы",
        "сообщества, которые вы создаёте или в которые вступаете, и публикуемые вами объявления",
        "события, которые вы создаёте, ведёте или на которые отвечаете: название, описание, обложка, время и место",
        "живые намерения (статус Live): активность и заметка, которые вы публикуете",
        "предложения встреч и детали их согласования с участниками",
        "обращения и жалобы, которые вы нам отправляете",
      ],
    },
    {
      heading: "3. Данные о местоположении",
      paragraphs: [
        "LiveSocial запрашивает геолокацию устройства только тогда, когда это нужно для действия — например, чтобы центрировать карту, опубликовать живое намерение или предложить место встречи. Вы можете отказать и в любой момент отозвать разрешение в настройках браузера или устройства.",
        "Выбранный город или общая область используются, чтобы показывать релевантные события, сообщества и места.",
        "Публичная выдача Live использует приблизительное местоположение, защищающее приватность. LiveSocial не публикует ваши точные координаты для других пользователей в публичной выдаче.",
        "Точное место встречи доступно только участникам этой встречи — в соответствии с правами, заложенными в продукте.",
        "Активность, относящаяся к сообществу, следует правилам доступа этого сообщества: контент только для участников не показывается в публичной или городской выдаче.",
      ],
    },
    {
      heading: "4. Аутентификация",
      paragraphs: [
        "Вы можете создать аккаунт с email и паролем или войти через Google. При входе через Google провайдер подтверждает вашу личность и передаёт базовые данные аккаунта: email и, если доступно, имя и фото. LiveSocial никогда не получает ваш пароль Google.",
      ],
    },
    {
      heading: "5. Уведомления",
      paragraphs: [
        "LiveSocial показывает уведомления внутри приложения о приглашениях, встречах, активности сообществ и событий. Дополнительно вы можете включить push-уведомления на устройстве или в браузере. Push всегда подключается по вашему выбору и отключается в настройках LiveSocial или в разрешениях устройства/браузера.",
      ],
    },
    {
      heading: "6. Техническая информация",
      paragraphs: ["Для работы и безопасности сервиса могут обрабатываться:"],
      bullets: [
        "базовая информация о браузере и устройстве",
        "журналы приложения и ошибок",
        "данные безопасности и диагностики, например неудачные попытки входа",
        "локальное хранилище на устройстве, необходимое для сохранения сессии, настроек (язык, город) и работы пригласительных ссылок",
      ],
    },
    {
      heading: "7. Как используются данные",
      bullets: [
        "чтобы предоставлять и поддерживать работу LiveSocial",
        "чтобы обеспечивать поиск людей, событий, сообществ и мест",
        "чтобы помогать предлагать и согласовывать встречи",
        "чтобы работали сообщества и события, включая правила доступа",
        "чтобы отправлять уведомления, о которых вы просили",
        "чтобы обеспечивать безопасность аккаунтов, контента и пользователей",
        "чтобы выявлять и предотвращать злоупотребления",
        "чтобы повышать надёжность и устранять проблемы",
        "чтобы соблюдать требования законодательства",
      ],
    },
    {
      heading: "8. Видимость и передача данных",
      paragraphs: [
        "То, что видят другие люди, зависит от настроек, которые вы выбрали для каждого объекта:",
      ],
      bullets: [
        "публичный контент может появляться в городской выдаче и на карте",
        "контент сообщества виден согласно настройкам обнаружения и доступа этого сообщества",
        "некоторые сообщества и события доступны только по ссылке, которой вы делитесь",
        "контент по приглашению или только для участников доступен лишь принятым людям",
        "детали встречи, включая согласованное точное место, доступны участникам этой встречи",
      ],
    },
    {
      heading: "9. Поставщики услуг",
      paragraphs: [
        "LiveSocial использует сторонние сервисы следующих категорий, которые обрабатывают данные по нашему поручению:",
      ],
      bullets: [
        "хостинг и серверная инфраструктура, включая базу данных и хранилище файлов",
        "аутентификация, включая выбранного вами провайдера входа",
        "карты и геосервисы для отображения карты и определения мест",
        "доставка email для сообщений, связанных с аккаунтом",
        "инфраструктура доставки push-уведомлений",
        "диагностика и сбор ошибок",
      ],
    },
    {
      heading: "10. Сроки хранения",
      paragraphs: [
        "Мы храним данные столько, сколько нужно для работы сервиса, для выполнения требований закона и безопасности либо до их удаления. Удалённый вами контент удаляется или становится недоступным в продукте; ограниченные копии могут какое-то время сохраняться в резервных копиях и журналах.",
      ],
    },
    {
      heading: "11. Удаление аккаунта и данных",
      paragraphs: [
        `Вы можете попросить удалить аккаунт и связанный контент, написав на ${LEGAL_CONTACT_EMAIL}. Мы подтвердим запрос и удалим данные, кроме случаев, когда обязаны их сохранить по закону или по причинам безопасности.`,
      ],
    },
    {
      heading: "12. Ваши права",
      paragraphs: [
        "В зависимости от вашей юрисдикции — например, в ЕЭЗ или Великобритании — вы можете иметь право:",
      ],
      bullets: [
        "получить доступ к своим персональным данным",
        "исправить неточные данные",
        "запросить удаление",
        "ограничить отдельные виды обработки",
        "возразить против отдельных видов обработки",
        "получить копию предоставленных вами данных в переносимом формате",
        "отозвать согласие там, где обработка основана на согласии, например доступ к геолокации или push-уведомления",
      ],
    },
    {
      heading: "13. Дети",
      paragraphs: [
        "LiveSocial не предназначен для детей. Возрастные требования определяются применимым законодательством и Условиями использования.",
      ],
    },
    {
      heading: "14. Безопасность",
      paragraphs: [
        "Мы применяем разумные технические и организационные меры: контроль доступа на уровне базы данных, шифрование при передаче, ограниченный доступ к продакшн-системам и обработку геоданных с защитой приватности. Ни один онлайн-сервис не может быть полностью защищён, поэтому мы не можем гарантировать абсолютную безопасность.",
      ],
    },
    {
      heading: "15. Изменения",
      paragraphs: [
        "Мы можем обновлять этот документ по мере развития LiveSocial. Существенные изменения будут отражены на этой странице с новой датой.",
      ],
    },
    {
      heading: "16. Контакты",
      paragraphs: [
        `По вопросам конфиденциальности напишите: ${LEGAL_CONTACT_EMAIL} (${LEGAL_OPERATOR_NAME.ru}).`,
      ],
    },
  ],
};

const termsEn: LegalDocument = {
  title: "Terms of Service",
  intro:
    "These Terms describe the deal between you and LiveSocial. Please read them — they are written in plain language on purpose.",
  sections: [
    {
      heading: "1. Agreement to these Terms",
      paragraphs: [
        "By creating an account or using LiveSocial you agree to these Terms and to the Privacy Policy. If you do not agree, please do not use the service.",
      ],
    },
    {
      heading: "2. What LiveSocial provides",
      paragraphs: ["LiveSocial is a product for meeting people offline. It lets you:"],
      bullets: [
        "discover people who are open to meeting right now",
        "discover, create and host events",
        "join and create communities",
        "publish live intentions and a live status",
        "propose and coordinate meetings",
        "discover places, where available in your city",
      ],
    },
    {
      heading: "3. Your account",
      paragraphs: ["You are responsible for:"],
      bullets: [
        "providing accurate account information",
        "keeping access to your account secure",
        "activity that happens through your account",
      ],
    },
    {
      heading: "4. Real-world interactions",
      paragraphs: [
        "LiveSocial helps people find each other, but it does not supervise, vet or guarantee users, events, communities, places or meetings. Descriptions and profiles are created by users.",
        "Use the same reasonable judgment you would use when meeting anyone new: agree on a public place when it makes sense, share only what you are comfortable sharing, and decide for yourself whether to attend.",
      ],
    },
    {
      heading: "5. Your content",
      paragraphs: [
        "You keep the rights to the content you publish. By publishing it on LiveSocial you grant us the limited, non-exclusive licence needed to host, store, display, process, transmit and format that content so the service can operate and show it to the audience you chose. This licence exists only to run LiveSocial and ends when your content is removed, except for copies retained as described in the Privacy Policy.",
      ],
    },
    {
      heading: "6. Acceptable use",
      paragraphs: ["You must not:"],
      bullets: [
        "impersonate another person or misrepresent who you are",
        "harass, threaten or intimidate other people",
        "publish illegal content or content that infringes others' rights",
        "spam, scam or send unsolicited promotions",
        "manipulate the service, its rankings or its discovery features",
        "attempt unauthorised access to accounts, data or systems",
        "abuse location or privacy features, including exposing someone's private or exact location without permission",
        "use LiveSocial to facilitate unlawful activity",
      ],
      // Cross-reference to the friendlier document.
    },
    {
      heading: "7. Communities and events",
      paragraphs: [
        "Creators and hosts are responsible for the content, accuracy and conduct of the communities and events they run. Access to a community or its events may depend on the settings the creator chose, such as discoverability, link access or member-only access.",
        "We may remove content or restrict accounts where necessary for safety, to address abuse, or to meet legal requirements.",
      ],
    },
    {
      heading: "8. Availability and changes",
      paragraphs: [
        "LiveSocial is in beta. Features can change, be added or be removed as the product evolves, and the service may be temporarily unavailable. We do not promise uninterrupted availability.",
      ],
    },
    {
      heading: "9. Suspension and termination",
      paragraphs: [
        "We may suspend or terminate access where proportionate — for violations of these Terms, for safety and security reasons, in response to abuse, or where required by law. You can stop using LiveSocial at any time and request deletion of your account.",
      ],
    },
    {
      heading: "10. Disclaimers",
      paragraphs: [
        "LiveSocial is provided as it is and as available. We do not warrant that content published by users is accurate, that meetings will take place, or that the service will be error-free.",
      ],
    },
    {
      heading: "11. Limitation of liability",
      paragraphs: [
        "To the extent permitted by law, LiveSocial is not liable for indirect or consequential losses arising from your use of the service. Nothing in these Terms limits liability that cannot be limited under applicable law, including mandatory consumer protection rights.",
      ],
    },
    {
      heading: "12. Applicable law",
      paragraphs: [
        "These Terms are governed by the laws applicable to the LiveSocial operator, subject to mandatory consumer protections that apply to you.",
      ],
    },
    {
      heading: "13. Changes to these Terms",
      paragraphs: [
        "We may update these Terms. The current version is always available on this page with the date it was last updated.",
      ],
    },
    {
      heading: "14. Contact",
      paragraphs: [`Questions about these Terms: ${LEGAL_CONTACT_EMAIL}.`],
    },
  ],
};

const termsRu: LegalDocument = {
  title: "Условия использования",
  intro:
    "Эти условия описывают договорённости между вами и LiveSocial. Мы намеренно написали их простым языком.",
  sections: [
    {
      heading: "1. Принятие условий",
      paragraphs: [
        "Создавая аккаунт или используя LiveSocial, вы соглашаетесь с этими условиями и с Политикой конфиденциальности. Если вы не согласны — пожалуйста, не пользуйтесь сервисом.",
      ],
    },
    {
      heading: "2. Что даёт LiveSocial",
      paragraphs: ["LiveSocial — продукт про офлайн-встречи. Он позволяет:"],
      bullets: [
        "находить людей, готовых встретиться прямо сейчас",
        "находить, создавать и вести события",
        "вступать в сообщества и создавать их",
        "публиковать живые намерения и статус Live",
        "предлагать и согласовывать встречи",
        "находить места, где это доступно в вашем городе",
      ],
    },
    {
      heading: "3. Ваш аккаунт",
      paragraphs: ["Вы отвечаете за:"],
      bullets: [
        "достоверность данных аккаунта",
        "сохранность доступа к аккаунту",
        "действия, совершённые через ваш аккаунт",
      ],
    },
    {
      heading: "4. Встречи в реальной жизни",
      paragraphs: [
        "LiveSocial помогает людям найти друг друга, но не контролирует, не проверяет и не гарантирует пользователей, события, сообщества, места и встречи. Описания и профили создают сами пользователи.",
        "Проявляйте ту же разумную осторожность, что и при знакомстве с любым новым человеком: выбирайте публичное место, когда это уместно, делитесь только тем, чем комфортно, и сами решайте, идти ли на встречу.",
      ],
    },
    {
      heading: "5. Ваш контент",
      paragraphs: [
        "Права на публикуемый контент остаются за вами. Публикуя его в LiveSocial, вы предоставляете нам ограниченную неисключительную лицензию, необходимую для размещения, хранения, отображения, обработки, передачи и форматирования контента, чтобы сервис работал и показывал его выбранной вами аудитории. Эта лицензия существует только для работы LiveSocial и прекращается при удалении контента, кроме копий, описанных в Политике конфиденциальности.",
      ],
    },
    {
      heading: "6. Допустимое использование",
      paragraphs: ["Запрещено:"],
      bullets: [
        "выдавать себя за другого человека или искажать свою личность",
        "преследовать, угрожать или запугивать других",
        "публиковать незаконный контент или контент, нарушающий права других",
        "рассылать спам, мошенничать, отправлять непрошеную рекламу",
        "манипулировать сервисом, его ранжированием и выдачей",
        "пытаться получить несанкционированный доступ к аккаунтам, данным или системам",
        "злоупотреблять функциями геолокации и приватности, включая раскрытие чужого частного или точного местоположения без разрешения",
        "использовать LiveSocial для содействия незаконной деятельности",
      ],
    },
    {
      heading: "7. Сообщества и события",
      paragraphs: [
        "Создатели и организаторы отвечают за содержание, достоверность и поведение в своих сообществах и событиях. Доступ к сообществу и его событиям зависит от настроек, выбранных создателем: обнаружение, доступ по ссылке или только для участников.",
        "Мы можем удалять контент или ограничивать аккаунты, когда это необходимо для безопасности, в ответ на злоупотребления или по требованию закона.",
      ],
    },
    {
      heading: "8. Доступность и изменения",
      paragraphs: [
        "LiveSocial работает в бета-версии. Функции могут меняться, появляться и исчезать по мере развития продукта, а сервис может быть временно недоступен. Мы не обещаем бесперебойную работу.",
      ],
    },
    {
      heading: "9. Приостановка и прекращение доступа",
      paragraphs: [
        "Мы можем приостановить или прекратить доступ соразмерно ситуации — при нарушении условий, по причинам безопасности, в ответ на злоупотребления или по требованию закона. Вы можете прекратить использование в любой момент и запросить удаление аккаунта.",
      ],
    },
    {
      heading: "10. Отказ от гарантий",
      paragraphs: [
        "LiveSocial предоставляется «как есть» и «как доступно». Мы не гарантируем достоверность пользовательского контента, факт проведения встреч и отсутствие ошибок в сервисе.",
      ],
    },
    {
      heading: "11. Ограничение ответственности",
      paragraphs: [
        "В пределах, допустимых законом, LiveSocial не отвечает за косвенные убытки, связанные с использованием сервиса. Ничто в этих условиях не ограничивает ответственность, которая не может быть ограничена по применимому праву, включая обязательные права потребителей.",
      ],
    },
    {
      heading: "12. Применимое право",
      paragraphs: [
        "Эти условия регулируются правом, применимым к оператору LiveSocial, с учётом обязательных норм защиты прав потребителей, действующих для вас.",
      ],
    },
    {
      heading: "13. Изменения условий",
      paragraphs: [
        "Мы можем обновлять эти условия. Актуальная версия всегда доступна на этой странице с датой последнего обновления.",
      ],
    },
    {
      heading: "14. Контакты",
      paragraphs: [`Вопросы по условиям: ${LEGAL_CONTACT_EMAIL}.`],
    },
  ],
};

const guidelinesEn: LegalDocument = {
  title: "Community Guidelines",
  intro:
    "LiveSocial is for real people meeting in real life. These few principles keep it that way.",
  sections: [
    {
      heading: "Principles",
      bullets: [
        "Be real — one genuine profile, honest photos, honest intentions.",
        "Respect other people, online and in person.",
        "Respect boundaries — a no, or no reply, is an answer.",
        "Protect people's privacy, including what they share with you privately.",
        "Don't harass, threaten or intimidate anyone.",
        "Don't impersonate other people, brands or communities.",
        "Don't spam, scam or promote through unwanted messages.",
        "Don't use LiveSocial for illegal activity.",
        "Never publish someone's private or exact location without their permission.",
        "Hosts: represent your events and communities honestly — place, time, audience and access.",
      ],
    },
    {
      heading: "If something feels wrong",
      paragraphs: [
        "If something feels unsafe or breaks these rules, use the available report tools where provided. Contact LiveSocial support where in-app reporting is unavailable.",
        `Support: ${LEGAL_CONTACT_EMAIL}`,
      ],
    },
    {
      heading: "What we may do",
      paragraphs: [
        "We may remove content, restrict features or close accounts when these guidelines or our Terms of Service are broken. We try to act proportionately, and safety comes first.",
      ],
    },
  ],
};

const guidelinesRu: LegalDocument = {
  title: "Правила сообщества",
  intro:
    "LiveSocial — про реальных людей и встречи в реальной жизни. Эти несколько принципов сохраняют такую атмосферу.",
  sections: [
    {
      heading: "Принципы",
      bullets: [
        "Будьте настоящими — один живой профиль, честные фото и честные намерения.",
        "Уважайте других людей — и онлайн, и вживую.",
        "Уважайте границы: «нет» или отсутствие ответа — это тоже ответ.",
        "Берегите приватность людей, включая то, чем с вами поделились лично.",
        "Не преследуйте, не угрожайте и не запугивайте.",
        "Не выдавайте себя за других людей, бренды или сообщества.",
        "Не спамьте, не мошенничайте, не продвигайте себя навязчивыми сообщениями.",
        "Не используйте LiveSocial для незаконной деятельности.",
        "Никогда не публикуйте чужое частное или точное местоположение без разрешения.",
        "Организаторам: честно описывайте события и сообщества — место, время, аудиторию и доступ.",
      ],
    },
    {
      heading: "Если что-то не так",
      paragraphs: [
        "Если что-то кажется небезопасным или нарушает правила, используйте доступные инструменты жалоб там, где они есть. Если жалоба в приложении недоступна, напишите в поддержку LiveSocial.",
        `Поддержка: ${LEGAL_CONTACT_EMAIL}`,
      ],
    },
    {
      heading: "Что можем сделать мы",
      paragraphs: [
        "Мы можем удалить контент, ограничить функции или закрыть аккаунт при нарушении этих правил или Условий использования. Мы стараемся действовать соразмерно, но безопасность важнее всего.",
      ],
    },
  ],
};

const documents: Record<LegalDocKey, Record<Locale, LegalDocument>> = {
  privacy: { en: privacyEn, ru: privacyRu },
  terms: { en: termsEn, ru: termsRu },
  guidelines: { en: guidelinesEn, ru: guidelinesRu },
};

export function legalDocument(key: LegalDocKey, locale: Locale): LegalDocument {
  return documents[key][locale] ?? documents[key].en;
}

/** Crawler-facing metadata: always English, never locale- or user-dependent. */
export const legalMeta: Record<LegalDocKey, { path: string; title: string; description: string }> = {
  privacy: {
    path: "/privacy",
    title: "LiveSocial — Privacy Policy",
    description:
      "How LiveSocial handles account, profile, location and notification data, and the privacy rights you have.",
  },
  terms: {
    path: "/terms",
    title: "LiveSocial — Terms of Service",
    description:
      "The terms for using LiveSocial: your account, your content, acceptable use, communities, events and real-world meetings.",
  },
  guidelines: {
    path: "/community-guidelines",
    title: "LiveSocial — Community Guidelines",
    description:
      "Simple rules that keep LiveSocial safe and real: be genuine, respect people and boundaries, protect privacy.",
  },
};
