import type { LegalLocaleBundle, LegalSection } from '../types';

function makeSections(prefix: 'privacy' | 'terms'): LegalSection[] {
  if (prefix === 'privacy') {
    return [
      { id: 'section-1', title: '1. Область действия и оператор', paragraphs: ['BLACK BOX Technology управляет автономным порталом идентификации и управления сессиями исключительно на accounts.bbtech.cloud.'] },
      { id: 'section-2', title: '2. Статус регистрации', paragraphs: ['Компания BLACK BOX Technology находится в процессе официального учреждения (ESTABLISHMENT IN PROCESS).'] },
      { id: 'section-3', title: '3. Данные от OAuth-провайдеров', paragraphs: ['Мы используем вход без пароля только через Google, Facebook и GitHub, получая подтверждённый email, ID провайдера, имя и URL аватара.'], bullets: ['Пароли не собираются и не хранятся.', 'Неподтверждённые email отклоняются.'] },
      { id: 'section-4', title: '4. Каноническое объединение email', paragraphs: ['Одинаковые подтверждённые адреса (включая googlemail.com -> gmail.com) автоматически объединяются в один аккаунт.'] },
      { id: 'section-5', title: '5. Телеметрия сессий и устройств', paragraphs: ['Фиксируются IP-адрес, ОС, браузер, устройство, сроки действия и сигнатуры клиента для контроля безопасности.'] },
      { id: 'section-6', title: '6. Публичный профиль без ПДн', paragraphs: ['Страница /{username} отображает только имя, @username и время обновления без email и данных безопасности.'] },
      { id: 'section-7', title: '7. Автономный доступ к аккаунту', paragraphs: ['BLACK BOX Accounts работает исключительно как автономный портал на accounts.bbtech.cloud.'] },
      { id: 'section-8', title: '8. Сессии аутентификации и локальное хранение', paragraphs: ['Состояние входа и жизненный цикл токенов управляются исключительно официальным SDK Firebase Authentication; локально хранятся язык, тема и локальные идентификаторы ограничений.'] },
      { id: 'section-9', title: '9. Ограничения и аудит', paragraphs: ['При блокировке браузера или устройства сигнатуры клиента сохраняются до снятия ограничения.'] },
      { id: 'section-10', title: '10. Резервирование имён', paragraphs: ['Прежний @username остаётся закреплённым исключительно за вашим аккаунтом.'] },
      { id: 'section-11', title: '11. Удаление аккаунта', paragraphs: ['Вы можете удалить аккаунт после повторной проверки (<15 мин) и ввода "DELETE".'] },
      { id: 'section-12', title: '12. Обновления политики', paragraphs: ['Изменения вступают в силу с момента публикации на этой странице.'] },
      { id: 'section-13', title: '13. Контакты', paragraphs: ['Поддержка: support@bbtech.cloud или +20 01275685610.'] },
    ];
  }
  return [
    { id: 'section-1', title: '1. Принятие условий', paragraphs: ['Используя BLACK BOX Accounts, вы соглашаетесь с настоящими Условиями использования.'] },
    { id: 'section-2', title: '2. Уведомление об операторе', paragraphs: ['Платформа управляется BLACK BOX Technology в процессе регистрации (ESTABLISHMENT IN PROCESS).'] },
    { id: 'section-3', title: '3. Требования к доступу', paragraphs: ['Требуется аккаунт Google, Facebook или GitHub с подтверждённым email.'] },
    { id: 'section-4', title: '4. Единый аккаунт', paragraphs: ['Все провайдеры с одинаковым подтверждённым email объединяются в один профиль.'] },
    { id: 'section-5', title: '5. Публичные имена', paragraphs: ['Имя (3–30 символов) не должно нарушать правила и использовать системные резервы.'] },
    { id: 'section-6', title: '6. Настройки аккаунта', paragraphs: ['Вы напрямую управляете именем, публичным @handle, связанными OAuth-провайдерами и параметрами безопасности в BLACK BOX Accounts.'] },
    { id: 'section-7', title: '7. Управление сессиями', paragraphs: ['Вы можете завершать сессии и блокировать устройства или браузеры в любое время.'] },
    { id: 'section-8', title: '8. Допустимое использование', paragraphs: ['Запрещены обход защиты источника и аутентификации, повторное использование отозванных токенов и несанкционированный сбор данных.'] },
    { id: 'section-9', title: '9. Блокировка доступа', paragraphs: ['Доступ может быть приостановлен при злоупотреблениях или угрозах безопасности.'] },
    { id: 'section-10', title: '10. Удаление аккаунта', paragraphs: ['Удаление из настроек безопасности выполняется немедленно и необратимо.'] },
    { id: 'section-11', title: '11. Доступность сервиса', paragraphs: ['Сервис предоставляется по принципу «как есть».'] },
    { id: 'section-12', title: '12. Ограничение ответственности', paragraphs: ['BLACK BOX Technology не отвечает за сбои внешних OAuth-провайдеров.'] },
    { id: 'section-13', title: '13. Поддержка', paragraphs: ['Связь: support@bbtech.cloud или +20 01275685610.'] },
  ];
}

export const ruLegal: LegalLocaleBundle = {
  privacyPolicy: {
    title: 'Политика конфиденциальности',
    subtitle: 'Как BLACK BOX Technology собирает, объединяет и защищает данные идентификации.',
    effectiveDateLabel: 'Дата вступления в силу',
    effectiveDate: '2 декабря 2026 г.',
    lastUpdatedLabel: 'Последнее обновление',
    lastUpdated: '2 декабря 2026 г.',
    tocTitle: 'Содержание',
    sections: makeSections('privacy'),
  },
  termsOfUse: {
    title: 'Условия использования',
    subtitle: 'Правила единого доступа, управления сессиями и безопасности в BLACK BOX Accounts.',
    effectiveDateLabel: 'Дата вступления в силу',
    effectiveDate: '2 декабря 2026 г.',
    lastUpdatedLabel: 'Последнее обновление',
    lastUpdated: '2 декабря 2026 г.',
    tocTitle: 'Содержание',
    sections: makeSections('terms'),
  },
};
