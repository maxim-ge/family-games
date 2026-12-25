export const newRoomName = () => {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'
  let name = ''
  while (name.length < 12) {
    const [n] = crypto.getRandomValues(new Uint8Array(1))
    if (n < 248) name += abc[n % 31] // 248 = 8 * 31, so every letter is as likely
  }
  return name
}
