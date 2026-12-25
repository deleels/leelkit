const two = (value: number) => String(value).padStart(2, '0');

export const localDay = (moment = new Date()) => `${moment.getFullYear()}-${two(moment.getMonth() + 1)}-${two(moment.getDate())}`;
