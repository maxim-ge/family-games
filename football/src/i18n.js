// The language of the buttons and messages, shared with the other games; English when this one lacks it
import {newStore} from 'shared/ui.js'
export const store = newStore('football')
const TEXT = {
  en: {
    title: 'Football', about: ['Jog in place to run: small steps are enough', 'Turn your body to look around', 'Lean the phone to step aside', 'Push the phone forward to hit the ball: it goes where you look, high or low', 'Look at Frosty, your teammate, and push: that is a pass', 'Swipe left or right before you push, and the ball curls; tap to make it straight again'],
    care: 'Make sure there is nothing and nobody within your reach. Hold the phone tight, with both hands, above all when you push.', hold: 'Hold the phone upright in front of you, look at where the goal will be, and press:',
    start: 'Play by moving', hands: 'Play with buttons', show: 'Look at the footballers', goal: 'GOAL!', fetch: '⚽ Ball to me', center: '⌖ Goal ahead', back: 'Back', settings: '⚙',
    asking: 'Asking for the sensors…', noAnswer: 'The browser did not answer about the sensors. Reload the page, or play with buttons.', notPhone: 'This is not a phone: it has no motion sensors. Open this page on a phone, or play here with buttons.',
    noSensors: (turns, moves) => `The browser gives this page no sensors (turning: ${turns ? 'yes' : 'no'}, movement: ${moves ? 'yes' : 'no'}). Allow motion sensors for this site in its settings, try Chrome or Safari, or play with buttons.`, refused: 'The sensors were not allowed. Reload the page and allow them, or play with buttons.',
    find: 'Jog to the ball', shoot: 'Push to shoot, swipe to curl', pass: 'Push to pass to Frosty', mate: 'Frosty has the ball: run to the goal', findHands: 'Drag to look, hold ▲ to run', shootHands: 'Hold “Hit” for a stronger one, slide it aside to curl', passHands: 'Hit to pass to Frosty',
    steps: 'Steps', weak: 'Weakest shot', strong: 'Strongest shot', from: 'Push that counts', full: 'Push for full strength', kmh: 'km/h', ms2: 'm/s²', reset: 'Usual settings', best: n => `best ${n} km/h`, last: (push, speed) => `Last push: ${push} m/s²${speed ? `, shot ${speed} km/h` : ''}`, scatter: 'Shots scatter', sound: 'Sound', on: 'on', off: 'off', copy: 'Copy the last 30 seconds', copied: 'Copied', failed: 'Could not copy', hit: 'Hit', less: 'less', more: 'more', turn: 'Drag to turn around them',
    numbers: n => `steps ${n.steps}   ${n.cadence} a second\nrun ${n.run}   aside ${n.side}\npushes ${n.pushes}   last ${n.peak} m/s²\nup ${n.up}   ahead ${n.ahead}\n${n.fps} frames a second   signals ${n.rate} a second`,
  },
  ru: {
    title: 'Футбол', about: ['Шагайте на месте, чтобы бежать: хватит маленьких шагов', 'Поворачивайтесь, чтобы смотреть вокруг', 'Наклоняйте телефон, чтобы шагнуть в сторону', 'Толкните телефон вперёд, чтобы ударить: мяч летит туда, куда вы смотрите, выше или ниже', 'Посмотрите на Фрости, он в вашей команде, и толкните: это пас', 'Проведите пальцем влево или вправо перед толчком, и мяч полетит по дуге; коснитесь, чтобы снова прямо'],
    care: 'Убедитесь, что рядом нет никого и ничего. Держите телефон крепко, двумя руками, особенно при толчке.', hold: 'Держите телефон прямо перед собой, встаньте лицом туда, где будут ворота, и нажмите:',
    start: 'Играть движением', hands: 'Играть кнопками', show: 'Посмотреть на футболистов', goal: 'ГОЛ!', fetch: '⚽ Мяч ко мне', center: '⌖ Ворота прямо', back: 'Назад', settings: '⚙',
    asking: 'Запрашиваем датчики…', noAnswer: 'Браузер не ответил про датчики. Перезагрузите страницу или играйте кнопками.', notPhone: 'Это не телефон: датчиков движения здесь нет. Откройте эту страницу на телефоне или играйте здесь кнопками.',
    noSensors: (turns, moves) => `Браузер не даёт странице датчики (поворот: ${turns ? 'да' : 'нет'}, движение: ${moves ? 'да' : 'нет'}). Разрешите датчики движения в настройках сайта, попробуйте Chrome или Safari, или играйте кнопками.`, refused: 'Датчики не разрешены. Перезагрузите страницу и разрешите их, или играйте кнопками.',
    find: 'Бегите к мячу', shoot: 'Толкните, чтобы ударить, проведите, чтобы закрутить', pass: 'Толкните, чтобы дать пас Фрости', mate: 'Мяч у Фрости: бегите к воротам', findHands: 'Ведите пальцем, чтобы смотреть, держите ▲, чтобы бежать', shootHands: 'Держите «Удар», чтобы сильнее, сдвиньте вбок, чтобы закрутить', passHands: 'Удар: пас Фрости',
    steps: 'Шаги', weak: 'Слабый удар', strong: 'Сильный удар', from: 'Толчок считается от', full: 'Полная сила от', kmh: 'км/ч', ms2: 'м/с²', reset: 'Обычные настройки', best: n => `рекорд ${n} км/ч`, last: (push, speed) => `Последний толчок: ${push} м/с²${speed ? `, удар ${speed} км/ч` : ''}`, scatter: 'Разброс ударов', sound: 'Звук', on: 'есть', off: 'нет', copy: 'Скопировать последние 30 секунд', copied: 'Скопировано', failed: 'Не удалось скопировать', hit: 'Удар', less: 'меньше', more: 'больше', turn: 'Ведите пальцем, чтобы осмотреть их',
    numbers: n => `шаги ${n.steps}   ${n.cadence} в секунду\nбег ${n.run}   в сторону ${n.side}\nтолчки ${n.pushes}   последний ${n.peak} м/с²\nвверх ${n.up}   вперёд ${n.ahead}\n${n.fps} кадров в секунду   сигналов ${n.rate} в секунду`,
  },
}
const chosen = store.get('lang') ?? navigator.language.slice(0, 2)
export let lang = TEXT[chosen] ? chosen : 'en'
export let t = TEXT[lang]
export const setLang = (next, keep = true) => { lang = next; t = TEXT[next]; if (keep) store.set('lang', next); document.documentElement.lang = next; document.title = t.title }
