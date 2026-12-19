/** Keeps a price or a number in left-to-right order inside right-to-left text (Arabic): the same as `<bdi dir="ltr">`, for a string. */
export const ltr = (text: string) => `\u2066${text}\u2069`
