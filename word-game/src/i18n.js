// The language of the buttons and messages, chosen on each device.
const TEXT = {
  en: {
    title: 'Christmas words', teams: ['Snowmen', 'Reindeer'], starting: 'Lighting the tree…',
    scan: 'Scan to join', copy: 'Copy the link', copied: 'Copied', players: n => `Players: ${n}`, nobody: 'Nobody yet',
    moveHint: 'Tap a player to move them to the other team', shuffle: 'Shuffle the teams', waiting: 'Waiting for a team, tap to add:',
    wordsLang: 'Language of the words', minutes: 'Minutes', own: 'My own big word', ownHint: 'Empty: a Christmas surprise, hidden until the start',
    ownProblem: {letters: 'Letters of the chosen language only', length: 'From 5 to 20 letters', few: 'Few words can be made from it. Press Start again to play it anyway'},
    start: 'Start', next: 'Next round', change: 'Change the teams', restart: 'New game', restartSure: 'Forget the score?', newRoom: 'New room', newRoomSure: 'Everyone will have to scan again. Sure?',
    round: n => `Round ${n}`, skip: 'Another word', skipSure: 'Drop this word?', end: 'End the round', endSure: 'End it now?', late: 'Join the game',
    words: n => `${n} ${n === 1 ? 'word' : 'words'}`, review: 'Review', reviewHint: 'Tap a word to reject it, or to accept it again',
    pending: n => `Not in the dictionary, to decide: ${n}`, accept: 'Accept', reject: 'Reject', count: 'Count the points',
    results: 'Results', win: t => `${t} win the round!`, draw: 'A draw! Merry Christmas to all!', total: 'Total', missed: 'Left under the tree: nobody found', possible: n => `The dictionary has ${n} words for it`,
    servers: s => `Public servers: MQTT ${s.mqtt.open} of ${s.mqtt.all}, Nostr ${s.nostr.open} of ${s.nostr.all}`, ways: {direct: 'direct', mqtt: 'by MQTT', nostr: 'by Nostr'}, linked: 'Connection', way: (way, ms) => `${way}${ms === null ? '' : `, ${(ms / 1000).toFixed(2)} s`}`, twoTabs: 'The game is already open in another tab. Close that tab to play here.', offline: 'No connection to the internet: new players cannot join', connection: 'Connection', left: 'away',
    addBot: 'Add a bot', levels: {low: 'low', medium: 'medium', high: 'high'}, remove: n => `Remove ${n}`, bots: ['Gingersnap', 'Snowball', 'Jingle', 'Tinsel', 'Cookie', 'Nutmeg', 'Sparkle', 'Mitten', 'Pudding', 'Icicle'],
    name: 'Your name', join: 'Join', connecting: 'Connecting…', slow: {servers: 'The connection services do not answer. Check the internet on this device, and turn off its VPN.', host: 'The PC is not found. Is the game open and visible on it? Scan the QR code again.', answer: 'The PC is found, but does not answer. Reload the page on the PC, and scan the QR code again.'}, code: 'Code',
    lost: 'Lost the PC. Reconnecting…', youIn: t => `You are in the team: ${t}`, noTeam: 'Wait: the host will choose your team', wait: 'Merry Christmas! Wait for the start on the PC', rename: 'Change the name',
    send: 'Send', clear: 'Clear', back: 'Delete a letter', mix: 'Mix the letters', tap: 'Tap the letters', sound: 'Sound',
    refused: {late: 'Too late', short: 'At least 3 letters', same: 'That is the big word', letters: 'Not from these letters', ours: 'Your team has it', taken: 'Already taken by the other team', unknown: 'Not in the dictionary', plural: 'It is a plural', 'no-team': 'You have no team yet'},
    appeal: 'It is a real word!', appealed: 'Sent to the review', reviewing: 'Time is up! Look at the PC', plus: n => `+${n}`,
    sameBrowser: 'This browser runs the game. Open the link on a phone, or in a private window.', badCode: 'The link is not complete. Scan the QR code again.',
    old: 'This browser cannot run the game: it needs HTTPS and a current browser.', failed: m => `Could not start: ${m}`, credits: 'Dictionaries and licenses',
  },
  ru: {
    title: 'Рождественские слова', teams: ['Снеговики', 'Олени'], starting: 'Зажигаем ёлку…',
    scan: 'Сканируйте, чтобы войти', copy: 'Скопировать ссылку', copied: 'Скопировано', players: n => `Игроков: ${n}`, nobody: 'Пока никого',
    moveHint: 'Нажмите на игрока, чтобы перевести его в другую команду', shuffle: 'Перемешать команды', waiting: 'Ждут команду, нажмите, чтобы добавить:',
    wordsLang: 'Язык слов', minutes: 'Минут', own: 'Своё большое слово', ownHint: 'Пусто: рождественский сюрприз, скрыт до старта',
    ownProblem: {letters: 'Только буквы выбранного языка', length: 'От 5 до 20 букв', few: 'Из него получается мало слов. Нажмите «Начать» ещё раз, чтобы всё равно играть'},
    start: 'Начать', next: 'Следующий раунд', change: 'Изменить команды', restart: 'Новая игра', restartSure: 'Сбросить счёт?', newRoom: 'Новая комната', newRoomSure: 'Всем придётся сканировать заново. Точно?',
    round: n => `Раунд ${n}`, skip: 'Другое слово', skipSure: 'Заменить это слово?', end: 'Закончить раунд', endSure: 'Закончить сейчас?', late: 'Войти в игру',
    words: n => `${n} ${plural(n, 'слово', 'слова', 'слов')}`, review: 'Проверка', reviewHint: 'Нажмите на слово, чтобы отклонить его или принять снова',
    pending: n => `Нет в словаре, решите: ${n}`, accept: 'Принять', reject: 'Отклонить', count: 'Посчитать очки',
    results: 'Итоги', win: t => `${t} выиграли раунд!`, draw: 'Ничья! Всех с Рождеством!', total: 'Общий счёт', missed: 'Осталось под ёлкой: никто не нашёл', possible: n => `В словаре для него ${n} ${plural(n, 'слово', 'слова', 'слов')}`,
    servers: s => `Открытые серверы: MQTT ${s.mqtt.open} из ${s.mqtt.all}, Nostr ${s.nostr.open} из ${s.nostr.all}`, ways: {direct: 'напрямую', mqtt: 'через MQTT', nostr: 'через Nostr'}, linked: 'Связь', way: (way, ms) => `${way}${ms === null ? '' : `, ${(ms / 1000).toFixed(2).replace('.', ',')} с`}`, twoTabs: 'Игра уже открыта в другой вкладке. Закройте её, чтобы играть здесь.', offline: 'Нет связи с интернетом: новые игроки не смогут войти', connection: 'Соединение', left: 'нет на связи',
    addBot: 'Добавить бота', levels: {low: 'слабый', medium: 'средний', high: 'сильный'}, remove: n => `Убрать: ${n}`, bots: ['Пряник', 'Снежок', 'Бубенчик', 'Мандаринка', 'Имбирёк', 'Карамелька', 'Звёздочка', 'Варежка', 'Пончик', 'Сосулька'],
    name: 'Ваше имя', join: 'Войти', connecting: 'Соединяемся…', slow: {servers: 'Службы соединения не отвечают. Проверьте интернет на этом устройстве и выключите VPN.', host: 'Компьютер не найден. Открыта ли на нём игра, и видна ли она на экране? Сканируйте QR-код ещё раз.', answer: 'Компьютер найден, но не отвечает. Обновите страницу на компьютере и отсканируйте QR-код ещё раз.'}, code: 'Код',
    lost: 'Нет связи с компьютером. Соединяемся…', youIn: t => `Ваша команда: ${t}`, noTeam: 'Подождите: ведущий выберет вам команду', wait: 'С Рождеством! Ждите старта на компьютере', rename: 'Изменить имя',
    send: 'Отправить', clear: 'Очистить', back: 'Стереть букву', mix: 'Перемешать буквы', tap: 'Нажимайте на буквы', sound: 'Звук',
    refused: {late: 'Поздно', short: 'Не меньше 3 букв', same: 'Это само большое слово', letters: 'Не из этих букв', ours: 'Уже есть у вашей команды', taken: 'Уже занято другой командой', unknown: 'Нет в словаре', plural: 'Это множественное число', 'no-team': 'У вас пока нет команды'},
    appeal: 'Такое слово есть!', appealed: 'Отправлено на проверку', reviewing: 'Время вышло! Смотрите на компьютер', plus: n => `+${n}`,
    sameBrowser: 'В этом браузере идёт сама игра. Откройте ссылку на телефоне или в приватном окне.', badCode: 'Ссылка неполная. Сканируйте QR-код ещё раз.',
    old: 'В этом браузере игра не работает: нужны HTTPS и современный браузер.', failed: m => `Не удалось запустить: ${m}`, credits: 'Словари и лицензии',
  },
}
function plural(n, one, few, many) {
  const a = n % 10, b = n % 100
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many
}
import {store} from './ui.js'
export let lang = store.get('lang') ?? (navigator.language.startsWith('ru') ? 'ru' : 'en')
export let t = TEXT[lang] ?? TEXT.en
export const setLang = next => { lang = next; t = TEXT[next]; store.set('lang', next); document.documentElement.lang = next; document.title = t.title }
