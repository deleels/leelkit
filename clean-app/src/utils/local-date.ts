const two = (value: number) => String(value).padStart(2, '0');

export const localDay = (moment = new Date()) => `${moment.getFullYear()}-${two(moment.getMonth() + 1)}-${two(moment.getDate())}`;

export const localDayAndTime = (moment: Date) => `${localDay(moment)} ${[moment.getHours(), moment.getMinutes(), moment.getSeconds()].map(two).join(':')}`;
