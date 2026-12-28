// The language of the buttons and messages, shared with the other games; English when this one lacks it
import {newStore} from 'shared/ui.js'
export const store = newStore('football')
const TEXT = {
  en: {
    title: 'Football', about: ['Jog in place to run: small steps are enough', 'Turn your body to look around', 'Lean the phone to step aside', 'Push the phone forward to hit the ball'],
    care: 'Make sure there is nothing and nobody within your reach. Hold the phone tight, with both hands.', hold: 'Hold the phone upright in front of you, look at where the goal will be, and press:',
    start: 'Play by moving', hands: 'Play with buttons', show: 'Look at the footballers', goal: 'GOAL!', center: '⌖ Goal ahead', back: 'Back', settings: '⚙',
    asking: 'Asking for the sensors…', noAnswer: 'The browser did not answer about the sensors. Reload the page, or play with buttons.', notPhone: 'This is not a phone: it has no motion sensors. Open this page on a phone, or play here with buttons.',
    noSensors: (turns, moves) => `The browser gives this page no sensors (turning: ${turns ? 'yes' : 'no'}, movement: ${moves ? 'yes' : 'no'}). Allow motion sensors for this site in its settings, try Chrome or Safari, or play with buttons.`, refused: 'The sensors were not allowed. Reload the page and allow them, or play with buttons.',
    find: 'Jog to the ball', shoot: 'Push the phone to hit the ball', findHands: 'Drag to look, hold ▲ to run', shootHands: 'Hold the button for a stronger hit',
    steps: 'Steps', pushes: 'Pushes', sound: 'Sound', on: 'on', off: 'off', copy: 'Copy the last 30 seconds', copied: 'Copied', failed: 'Could not copy', hit: 'Hit', less: 'Less sensitive', more: 'More sensitive', turn: 'Drag to turn around them',
    numbers: n => `steps ${n.steps}   ${n.cadence} a second\nrun ${n.run}   aside ${n.side}\npushes ${n.pushes}   last ${n.peak} m/s²\nup ${n.up}   ahead ${n.ahead}\n${n.fps} frames a second   signals ${n.rate} a second`,
  },
  ru: {
    title: 'Футбол', about: ['Шагайте на месте, чтобы бежать: хватит маленьких шагов', 'Поворачивайтесь, чтобы смотреть вокруг', 'Наклоняйте телефон, чтобы шагнуть в сторону', 'Толкните телефон вперёд, чтобы ударить по мячу'],
    care: 'Убедитесь, что рядом нет никого и ничего. Держите телефон крепко, двумя руками.', hold: 'Держите телефон прямо перед собой, встаньте лицом туда, где будут ворота, и нажмите:',
    start: 'Играть движением', hands: 'Играть кнопками', show: 'Посмотреть на футболистов', goal: 'ГОЛ!', center: '⌖ Ворота прямо', back: 'Назад', settings: '⚙',
    asking: 'Запрашиваем датчики…', noAnswer: 'Браузер не ответил про датчики. Перезагрузите страницу или играйте кнопками.', notPhone: 'Это не телефон: датчиков движения здесь нет. Откройте эту страницу на телефоне или играйте здесь кнопками.',
    noSensors: (turns, moves) => `Браузер не даёт странице датчики (поворот: ${turns ? 'да' : 'нет'}, движение: ${moves ? 'да' : 'нет'}). Разрешите датчики движения в настройках сайта, попробуйте Chrome или Safari, или играйте кнопками.`, refused: 'Датчики не разрешены. Перезагрузите страницу и разрешите их, или играйте кнопками.',
    find: 'Бегите к мячу', shoot: 'Толкните телефон, чтобы ударить', findHands: 'Ведите пальцем, чтобы смотреть, держите ▲, чтобы бежать', shootHands: 'Держите кнопку, чтобы ударить сильнее',
    steps: 'Шаги', pushes: 'Толчки', sound: 'Звук', on: 'есть', off: 'нет', copy: 'Скопировать последние 30 секунд', copied: 'Скопировано', failed: 'Не удалось скопировать', hit: 'Удар', less: 'Менее чувствительно', more: 'Более чувствительно', turn: 'Ведите пальцем, чтобы осмотреть их',
    numbers: n => `шаги ${n.steps}   ${n.cadence} в секунду\nбег ${n.run}   в сторону ${n.side}\nтолчки ${n.pushes}   последний ${n.peak} м/с²\nвверх ${n.up}   вперёд ${n.ahead}\n${n.fps} кадров в секунду   сигналов ${n.rate} в секунду`,
  },
}
const chosen = store.get('lang') ?? navigator.language.slice(0, 2)
export let lang = TEXT[chosen] ? chosen : 'en'
export let t = TEXT[lang]
export const setLang = (next, keep = true) => { lang = next; t = TEXT[next]; if (keep) store.set('lang', next); document.documentElement.lang = next; document.title = t.title }
