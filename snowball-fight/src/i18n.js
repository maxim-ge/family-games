// The language of the buttons and messages, chosen on each device.
const TEXT = {
  en: {
    title: 'Snowball fight', teams: ['Snowmen', 'Reindeer'], starting: 'Rolling snowballs…',
    scan: 'Scan to join', copy: 'Copy the link', copied: 'Copied', nobody: 'Bots fill the empty places. Start now to watch them fight, or scan the code to join',
    moveHint: 'Tap a player to move them to the other team. Bots fill the empty places', shuffle: 'Shuffle the teams', waiting: 'The teams are full, waiting:',
    level: 'Bots', levels: {low: 'weak', medium: 'medium', high: 'strong'}, remove: n => `Remove ${n}`, left: 'away',
    bots: ['Gingersnap', 'Snowball', 'Jingle', 'Tinsel', 'Cookie', 'Nutmeg', 'Sparkle', 'Mitten', 'Pudding', 'Icicle'],
    start: 'Start', next: 'Next round', change: 'Change the teams', restart: 'New game', restartSure: 'Forget the points?', newRoom: 'New room', newRoomSure: 'Everyone will have to scan again. Sure?',
    round: n => `Round ${n}`, end: 'End the round', endSure: 'End it now?', late: 'Join the game', win: t => `${t} win!`, draw: 'A draw!', points: 'Points', field: 'The fortresses of the Snowmen and the Reindeer',
    out: n => `${n} is out!`, clash: 'Poof!', cries: {},
    servers: s => `Public servers: MQTT ${s.mqtt.open} of ${s.mqtt.all}, Nostr ${s.nostr.open} of ${s.nostr.all}`, ways: {direct: 'direct', mqtt: 'by MQTT', nostr: 'by Nostr'}, linked: 'Connection', way: (way, ms) => `${way}${ms === null ? '' : `, ${(ms / 1000).toFixed(2)} s`}`, twoTabs: 'The game is already open in another tab. Close that tab to play here.', offline: 'No connection to the internet: new players cannot join', connection: 'Connection',
    name: 'Your name', join: 'Join', connecting: 'Connecting…', slow: {servers: 'The connection services do not answer. Check the internet on this device, and turn off its VPN.', host: 'The PC is not found. Is the game open and visible on it? Scan the QR code again.', answer: 'The PC is found, but does not answer. Reload the page on the PC, and scan the QR code again.'}, code: 'Code',
    lost: 'Lost the PC. Reconnecting…', youIn: t => `You are in the team: ${t}`, full: 'The teams are full. Wait for the next round', wait: 'Wait for the start on the PC', rename: 'Change the name',
    rolling: s => `Rolling… ${s} s`, ready: 'Ready!', pull: 'Pull the snowball back, and let go', weak: 'You are knocked out, but still throw, only weaker', again: 'Throw again like this',
    sizes: {small: 'Small', big: 'Big'}, waits: 'Wait after a throw:', less: 'Shorter', more: 'Longer', seconds: s => `${s} s`, uses: {small: 'for the characters', big: 'for the fortress'}, size: 'Size of the snowball', sling: 'Slingshot: pull the snowball back',
    won: 'Your team won!', lostRound: 'This time they won', look: 'Look at the PC', sound: 'Sound',
    sameBrowser: 'This browser runs the game. Open the link on a phone, or in a private window.', badCode: 'The link is not complete. Scan the QR code again.',
    old: 'This browser cannot run the game: it needs HTTPS and a current browser.', failed: m => `Could not start: ${m}`, credits: 'Libraries and sounds',
  },
  ru: {
    title: 'Битва снежками', teams: ['Снеговики', 'Олени'], starting: 'Лепим снежки…',
    scan: 'Сканируйте, чтобы войти', copy: 'Скопировать ссылку', copied: 'Скопировано', nobody: 'Пустые места займут боты. Можно начать и посмотреть на их бой, или отсканировать код и войти',
    moveHint: 'Нажмите на игрока, чтобы перевести его в другую команду. Пустые места займут боты', shuffle: 'Перемешать команды', waiting: 'Команды полны, ждут:',
    level: 'Боты', levels: {low: 'слабые', medium: 'средние', high: 'сильные'}, remove: n => `Убрать: ${n}`, left: 'нет на связи',
    bots: ['Пряник', 'Снежок', 'Бубенчик', 'Мандаринка', 'Имбирёк', 'Карамелька', 'Звёздочка', 'Варежка', 'Пончик', 'Сосулька'],
    start: 'Начать', next: 'Следующий раунд', change: 'Изменить команды', restart: 'Новая игра', restartSure: 'Сбросить очки?', newRoom: 'Новая комната', newRoomSure: 'Всем придётся сканировать заново. Точно?',
    round: n => `Раунд ${n}`, end: 'Закончить раунд', endSure: 'Закончить сейчас?', late: 'Войти в игру', win: t => `${t} победили!`, draw: 'Ничья!', points: 'Очки', field: 'Крепости Снеговиков и Оленей',
    out: n => `${n}: выбит!`, clash: 'Пуф!', cries: {'Aaaah!': 'А-а-а-а!', 'Squawk!': 'Кар-р-р!', 'Wheeee!': 'Уи-и-и!', 'Quack-quack!': 'Кря-кря!', 'Ow-ow-ow!': 'Ой-ой-ой!', 'Boing!': 'Боинг!', 'Brrrrr!': 'Бр-р-р-р!', 'Tweet?!': 'Чирик?!', 'Cuckoo!': 'Ку-ку!', 'Hee-hee!': 'Хи-хи!'},
    servers: s => `Открытые серверы: MQTT ${s.mqtt.open} из ${s.mqtt.all}, Nostr ${s.nostr.open} из ${s.nostr.all}`, ways: {direct: 'напрямую', mqtt: 'через MQTT', nostr: 'через Nostr'}, linked: 'Связь', way: (way, ms) => `${way}${ms === null ? '' : `, ${(ms / 1000).toFixed(2).replace('.', ',')} с`}`, twoTabs: 'Игра уже открыта в другой вкладке. Закройте её, чтобы играть здесь.', offline: 'Нет связи с интернетом: новые игроки не смогут войти', connection: 'Соединение',
    name: 'Ваше имя', join: 'Войти', connecting: 'Соединяемся…', slow: {servers: 'Службы соединения не отвечают. Проверьте интернет на этом устройстве и выключите VPN.', host: 'Компьютер не найден. Открыта ли на нём игра, и видна ли она на экране? Сканируйте QR-код ещё раз.', answer: 'Компьютер найден, но не отвечает. Обновите страницу на компьютере и отсканируйте QR-код ещё раз.'}, code: 'Код',
    lost: 'Нет связи с компьютером. Соединяемся…', youIn: t => `Ваша команда: ${t}`, full: 'Команды полны. Подождите следующего раунда', wait: 'Ждите старта на компьютере', rename: 'Изменить имя',
    rolling: s => `Лепим… ${s.replace('.', ',')} с`, ready: 'Готово!', pull: 'Оттяните снежок и отпустите', weak: 'Вас выбили, но вы ещё бросаете, только слабее', again: 'Бросить так же',
    sizes: {small: 'Маленький', big: 'Большой'}, waits: 'Ждать после броска:', less: 'Меньше', more: 'Больше', seconds: s => `${String(s).replace('.', ',')} с`, uses: {small: 'по игрокам', big: 'по крепости'}, size: 'Размер снежка', sling: 'Рогатка: оттяните снежок',
    won: 'Ваша команда победила!', lostRound: 'В этот раз победили они', look: 'Смотрите на компьютер', sound: 'Звук',
    sameBrowser: 'В этом браузере идёт сама игра. Откройте ссылку на телефоне или в приватном окне.', badCode: 'Ссылка неполная. Сканируйте QR-код ещё раз.',
    old: 'В этом браузере игра не работает: нужны HTTPS и современный браузер.', failed: m => `Не удалось запустить: ${m}`, credits: 'Библиотеки и звуки',
  },
}
import {store} from './ui.js'
// The games share the language, and another one may have more of them: here it is English then, and the choice is kept for the others
const chosen = store.get('lang') ?? navigator.language.slice(0, 2)
export let lang = TEXT[chosen] ? chosen : 'en'
export let t = TEXT[lang]
export const setLang = (next, remember = true) => { lang = next; t = TEXT[next]; if (remember) store.set('lang', next); document.documentElement.lang = next; document.title = t.title }
