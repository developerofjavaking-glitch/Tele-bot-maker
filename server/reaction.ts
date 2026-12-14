export const DEFAULT_REACTIONS = ['🔥', '😍', '❤️', '👍', '🤩', '🎉', '⚡', '🥰'];

export interface ReactionBotConfig {
  reactions: string[];
  isBig?: boolean;
}

export function pickRandomReaction(reactions?: string[]): string {
  const pool = reactions && reactions.length > 0 ? reactions : DEFAULT_REACTIONS;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function buildReactionStartPayload(
  botUsername: string | undefined,
  firstName: string = 'বন্ধু'
) {
  const safeName = firstName
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const username = botUsername || 'your_bot';
  const groupUrl = `https://t.me/${username}?startgroup=true`;
  const channelUrl = `https://t.me/${username}?startchannel=true`;

  const caption =
    `হ্যালো ${safeName}! 👋\n\n` +
    `আমাকে আপনার গ্রুপ অথবা চ্যানেলে <b>Admin</b> হিসেবে অ্যাড করুন। ` +
    `গ্রুপ বা চ্যানেলে কেউ যেকোনো মেসেজ দিলে আমি সুন্দর সুন্দর রিয়্যাকশন দেব!\n\n` +
    `⚠️ <i>রিয়্যাকশন কাজ করার জন্য আমাকে অবশ্যই Admin বানাতে হবে ` +
    `(চ্যানেলে অন্তত "Post Messages" রাইট সহ)। শুধু সাধারণ মেম্বার হিসেবে থাকলে ` +
    `রিয়্যাকশন কাজ করবে না — এটা Telegram-এর নিজস্ব সীমাবদ্ধতা।</i>`;

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: '➕ Add to Group', url: groupUrl },
        { text: '📢 Add to Channel', url: channelUrl },
      ],
    ],
  };

  return { caption, replyMarkup, groupUrl, channelUrl };
}
