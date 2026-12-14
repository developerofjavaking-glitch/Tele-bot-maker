import {
  safeEvaluate,
  getCalculatorKeyboard,
  formatCalculatorMessage,
} from './calculator.js';
import {
  DEFAULT_REACTIONS,
  pickRandomReaction,
  buildReactionStartPayload,
} from './reaction.js';
import { logger } from './logger.js';

const TELEGRAM_API_BASE = 'https://api.telegram.org';

export type BotType = 'calculator' | 'reaction';

export interface BotRuntimeConfig {
  botType: BotType;
  reactions?: string[];
  isBig?: boolean;
  botUsername?: string;
}

export interface BotInfo {
  id: number;
  is_bot: boolean;
  first_name: string;
  username: string;
  can_join_groups?: boolean;
  can_read_all_group_messages?: boolean;
  supports_inline_queries?: boolean;
}

// Memory store for active inline calculator sessions
// key: `${chatId}:${messageId}` -> current expression string
const calculatorSessions = new Map<string, { expr: string; lastResult?: string; updatedAt: number }>();

// Per-token bot configuration (calculator vs reaction)
const botConfigs = new Map<string, BotRuntimeConfig>();

export function setBotConfig(token: string, config: BotRuntimeConfig) {
  const existing = botConfigs.get(token);
  botConfigs.set(token, {
    ...existing,
    ...config,
    reactions: config.reactions && config.reactions.length > 0 ? config.reactions : existing?.reactions || DEFAULT_REACTIONS,
  });
}

export function getBotConfig(token: string): BotRuntimeConfig {
  return botConfigs.get(token) || { botType: 'calculator', reactions: DEFAULT_REACTIONS, isBig: false };
}

// Cleanup stale sessions after 1 hour
setInterval(() => {
  const now = Date.now();
  for (const [key, session] of calculatorSessions.entries()) {
    if (now - session.updatedAt > 3600000) {
      calculatorSessions.delete(key);
    }
  }
}, 300000);

export async function fetchTelegramApi(token: string, method: string, payload?: any) {
  const url = `${TELEGRAM_API_BASE}/bot${token}/${method}`;
  const options: RequestInit = {
    method: payload ? 'POST' : 'GET',
    headers: payload ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  };

  const response = await fetch(url, options);
  const data = await response.json();
  return data;
}

export async function getBotInfo(token: string): Promise<{ ok: boolean; result?: BotInfo; description?: string }> {
  try {
    return await fetchTelegramApi(token, 'getMe');
  } catch (err: any) {
    return { ok: false, description: err?.message || 'Failed to connect to Telegram API' };
  }
}

export async function setBotWebhook(token: string, webhookUrl: string): Promise<{ ok: boolean; result?: boolean; description?: string }> {
  try {
    return await fetchTelegramApi(token, 'setWebhook', {
      url: webhookUrl,
      drop_pending_updates: false,
      allowed_updates: ['message', 'callback_query', 'channel_post'],
    });
  } catch (err: any) {
    return { ok: false, description: err?.message || 'Failed to set webhook' };
  }
}

export async function deleteBotWebhook(token: string): Promise<{ ok: boolean; result?: boolean; description?: string }> {
  try {
    return await fetchTelegramApi(token, 'deleteWebhook', { drop_pending_updates: false });
  } catch (err: any) {
    return { ok: false, description: err?.message || 'Failed to delete webhook' };
  }
}

export async function sendTelegramMessage(
  token: string,
  chatId: number | string,
  text: string,
  replyMarkup?: any,
  parseMode: 'Markdown' | 'HTML' = 'Markdown'
) {
  try {
    return await fetchTelegramApi(token, 'sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: parseMode,
      reply_markup: replyMarkup,
    });
  } catch (err: any) {
    logger.addLog('telegram', 'error', `Failed to send message to chat ${chatId}: ${err?.message || err}`);
    console.error('Error sending Telegram message:', err);
  }
}

export async function setTelegramMessageReaction(
  token: string,
  chatId: number | string,
  messageId: number,
  emoji: string,
  isBig: boolean = false
) {
  return await fetchTelegramApi(token, 'setMessageReaction', {
    chat_id: chatId,
    message_id: messageId,
    reaction: [{ type: 'emoji', emoji }],
    is_big: isBig,
  });
}

export async function editTelegramMessage(
  token: string,
  chatId: number | string,
  messageId: number,
  text: string,
  replyMarkup?: any
) {
  try {
    return await fetchTelegramApi(token, 'editMessageText', {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: 'Markdown',
      reply_markup: replyMarkup,
    });
  } catch (err: any) {
    console.error('Error editing Telegram message:', err);
  }
}

export async function answerTelegramCallbackQuery(token: string, callbackQueryId: string, text?: string) {
  try {
    return await fetchTelegramApi(token, 'answerCallbackQuery', {
      callback_query_id: callbackQueryId,
      text,
    });
  } catch (err: any) {
    console.error('Error answering callback query:', err);
  }
}

// Process an incoming Telegram update (Calculator Bot or Reaction Bot)
export async function processTelegramUpdate(token: string, update: any, configOverride?: BotRuntimeConfig) {
  const config = configOverride || getBotConfig(token);

  if (config.botType === 'reaction') {
    await processReactionUpdate(token, update, config);
    return;
  }

  // 1. Handle Inline Keyboard button press (CallbackQuery)
  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = cq.message?.chat?.id;
    const messageId = cq.message?.message_id;
    const action = cq.data || '';
    const userFrom = cq.from?.username ? `@${cq.from.username}` : (cq.from?.first_name || 'User');
    const userId = cq.from?.id;
    const buttonLabel = action.replace('calc:', '');

    logger.addLog('keypad', 'info', `🔘 Button [${buttonLabel}] clicked by ${userFrom}`, {
      user: userFrom,
      userId,
      chatId,
      messageId,
      button: buttonLabel,
      opType: 'keypad',
    });

    if (!chatId || !messageId) {
      await answerTelegramCallbackQuery(token, cq.id);
      return;
    }

    const sessionKey = `${chatId}:${messageId}`;
    let session = calculatorSessions.get(sessionKey) || { expr: '', updatedAt: Date.now() };
    let note: string | undefined;

    if (action === 'calc:ac') {
      session.expr = '';
      session.lastResult = undefined;
      await answerTelegramCallbackQuery(token, cq.id, 'Cleared');
      logger.addLog('calc', 'info', `🔄 Keypad display cleared for Chat ${chatId}`, {
        user: userFrom,
        userId,
        chatId,
        messageId,
        opType: 'keypad',
      });
    } else if (action === 'calc:del') {
      if (session.expr.length > 0) {
        session.expr = session.expr.slice(0, -1);
      }
      await answerTelegramCallbackQuery(token, cq.id);
    } else if (action === '=') {
      // Handled in calc:=
    } else if (action === 'calc:=') {
      if (!session.expr.trim()) {
        note = 'Please enter an expression first';
        await answerTelegramCallbackQuery(token, cq.id, 'Expression is empty');
      } else {
        const tStart = performance.now();
        const evalRes = safeEvaluate(session.expr);
        const durationMs = Math.round((performance.now() - tStart) * 10) / 10;

        if (evalRes.success && evalRes.result !== undefined) {
          session.lastResult = evalRes.result;
          await answerTelegramCallbackQuery(token, cq.id, `= ${evalRes.result}`);
          logger.addLog('calc', 'success', `🧮 Keypad calculated: "${session.expr}" = ${evalRes.result} (${durationMs}ms)`, {
            user: userFrom,
            userId,
            chatId,
            messageId,
            input: session.expr,
            result: evalRes.result,
            durationMs,
            opType: 'keypad',
          });
        } else {
          note = evalRes.error || 'Calculation error';
          await answerTelegramCallbackQuery(token, cq.id, 'Error in calculation');
          logger.addLog('calc', 'warn', `⚠️ Keypad calculation error on "${session.expr}": ${note}`, {
            user: userFrom,
            userId,
            chatId,
            messageId,
            input: session.expr,
            error: note,
            opType: 'keypad',
          });
        }
      }
    } else if (action === 'calc:help') {
      await answerTelegramCallbackQuery(
        token,
        cq.id,
        'Type any math in chat e.g. 25*4 or sqrt(144) or use the buttons!'
      );
    } else if (action.startsWith('calc:')) {
      const char = action.replace('calc:', '');
      if (session.lastResult !== undefined && ['+', '-', '*', '/', '^', '%'].includes(char)) {
        session.expr = session.lastResult + char;
        session.lastResult = undefined;
      } else if (session.lastResult !== undefined && !['+', '-', '*', '/', '^', '%'].includes(char)) {
        session.expr = char;
        session.lastResult = undefined;
      } else {
        session.expr += char;
      }
      await answerTelegramCallbackQuery(token, cq.id);
    }

    session.updatedAt = Date.now();
    calculatorSessions.set(sessionKey, session);

    const updatedText = formatCalculatorMessage(session.expr, session.lastResult, note);
    await editTelegramMessage(
      token,
      chatId,
      messageId,
      updatedText,
      getCalculatorKeyboard(session.expr)
    );
    return;
  }

  // 2. Handle Text Message
  if (update.message && update.message.text) {
    const msg = update.message;
    const chatId = msg.chat.id;
    const rawText = msg.text.trim();
    const userFirstName = msg.from?.first_name || 'Friend';
    const userHandle = msg.from?.username ? `@${msg.from.username}` : userFirstName;
    const userId = msg.from?.id;

    logger.addLog('telegram', 'info', `📥 Message from ${userHandle} (Chat ${chatId}): "${rawText}"`, {
      user: userHandle,
      userId,
      chatId,
      messageId: msg.message_id,
      rawText,
      opType: 'command',
    });

    // Start / Help / Calc command
    if (rawText.startsWith('/start') || rawText.startsWith('/help') || rawText === '/calc') {
      const welcomeText =
        `👋 *Hello ${userFirstName}!*\n` +
        `Welcome to your *JavaScript Telegram Calculator Bot* 🧮\n\n` +
        `*How to use:*\n` +
        `1️⃣ *Direct Message:* Send any math problem directly:\n` +
        `   • \`150 * 4 + 85\`\n` +
        `   • \`(1200 - 350) / 5\`\n` +
        `   • \`sqrt(144) + 2^4\`\n` +
        `   • \`15% of 850\`\n` +
        `   • \`sin(45 deg) * 10\`\n` +
        `   • \`২৫ * ৪ + ১০\` _(Bengali digits supported!)_\n\n` +
        `2️⃣ *Interactive Keypad:* Click the buttons below! 👇`;

      const sentMsg: any = await sendTelegramMessage(
        token,
        chatId,
        welcomeText,
        getCalculatorKeyboard('')
      );

      if (sentMsg?.result?.message_id) {
        calculatorSessions.set(`${chatId}:${sentMsg.result.message_id}`, {
          expr: '',
          updatedAt: Date.now(),
        });
      }

      logger.addLog('telegram', 'success', `📤 Sent welcome message & keypad to ${userHandle} (Chat ${chatId})`, {
        user: userHandle,
        userId,
        chatId,
        opType: 'command',
      });
      return;
    }

    // Direct math expression handling
    let mathExpr = rawText;
    if (mathExpr.startsWith('/calc ')) {
      mathExpr = mathExpr.replace('/calc ', '').trim();
    }

    let opType: 'arithmetic' | 'percentage' | 'root' | 'power' | 'trig' = 'arithmetic';
    if (mathExpr.includes('%')) opType = 'percentage';
    else if (/sqrt|cbrt/.test(mathExpr)) opType = 'root';
    else if (mathExpr.includes('^')) opType = 'power';
    else if (/sin|cos|tan|log/.test(mathExpr)) opType = 'trig';

    const tStart = performance.now();
    const evalRes = safeEvaluate(mathExpr);
    const durationMs = Math.round((performance.now() - tStart) * 10) / 10;

    if (evalRes.success && evalRes.result !== undefined) {
      logger.addLog('calc', 'success', `🧮 Evaluated: "${mathExpr}" = ${evalRes.result} (${durationMs}ms)`, {
        user: userHandle,
        userId,
        chatId,
        messageId: msg.message_id,
        rawText,
        input: mathExpr,
        result: evalRes.result,
        durationMs,
        opType,
      });

      const reply =
        `🧮 *Calculation Result*\n━━━━━━━━━━━━━━━━━━━━\n` +
        `📥 *Input:* \`${mathExpr}\`\n` +
        `📤 *Result:* \`= ${evalRes.result}\`\n━━━━━━━━━━━━━━━━━━━━\n` +
        `💡 _Send another calculation anytime or type /calc for keypad!_`;

      await sendTelegramMessage(token, chatId, reply);
      logger.addLog('telegram', 'success', `📤 Reply sent to ${userHandle}: "= ${evalRes.result}"`, {
        user: userHandle,
        userId,
        chatId,
        opType,
      });
    } else {
      const looksLikeMath = /[0-9\+\-\*\/\%\^\(\)\=]|sqrt|sin|cos|tan|pi|log/i.test(mathExpr);
      if (looksLikeMath || rawText.startsWith('/')) {
        logger.addLog('calc', 'warn', `⚠️ Math syntax error for "${mathExpr}": ${evalRes.error}`, {
          user: userHandle,
          userId,
          chatId,
          messageId: msg.message_id,
          input: mathExpr,
          error: evalRes.error,
          opType,
        });
        const errorReply =
          `⚠️ *Could not calculate:*\n\`${mathExpr}\`\n\n` +
          `❌ *Error:* ${evalRes.error || 'Invalid syntax'}\n\n` +
          `💡 *Examples:*\n• \`25 * 40\`\n• \`sqrt(64) + 12\`\n• \`20% of 500\`\n• Type \`/calc\` for keypad`;
        await sendTelegramMessage(token, chatId, errorReply);
      } else {
        const hintReply =
          `🤖 *I am your Calculator Bot!*\n\n` +
          `Please send any mathematical expression (e.g. \`50 * 12 + 100\`) or type \`/calc\` to open the interactive keypad!`;
        await sendTelegramMessage(token, chatId, hintReply, getCalculatorKeyboard(''));
        logger.addLog('telegram', 'info', `📤 Sent hint guide to ${userHandle}`, {
          user: userHandle,
          chatId,
          opType: 'command',
        });
      }
    }
  }
}

// Process an incoming Telegram update for Reaction Bot mode
async function processReactionUpdate(token: string, update: any, config: BotRuntimeConfig) {
  const incomingMsg = update.message;
  const channelPost = update.channel_post;

  // 1. Handle /start command
  if (incomingMsg?.text && incomingMsg.text.trim().startsWith('/start')) {
    const chatId = incomingMsg.chat.id;
    const firstName = incomingMsg.from?.first_name || 'বন্ধু';
    const userHandle = incomingMsg.from?.username ? `@${incomingMsg.from.username}` : firstName;

    logger.addLog('telegram', 'info', `📥 /start command from ${userHandle} (Chat ${chatId})`, {
      user: userHandle,
      userId: incomingMsg.from?.id,
      chatId,
      messageId: incomingMsg.message_id,
      rawText: incomingMsg.text,
      opType: 'command',
    });

    let botUsername = config.botUsername;
    if (!botUsername) {
      const me = await getBotInfo(token);
      if (me.ok && me.result?.username) {
        botUsername = me.result.username;
        setBotConfig(token, { ...config, botUsername });
      }
    }

    const { caption, replyMarkup } = buildReactionStartPayload(botUsername, firstName);
    await sendTelegramMessage(token, chatId, caption, replyMarkup, 'HTML');

    logger.addLog('telegram', 'success', `📤 Sent Reaction Bot Add-to-Group/Channel guide to ${userHandle}`, {
      user: userHandle,
      chatId,
      opType: 'command',
    });
    return;
  }

  // 2. Auto-react to Group, Supergroup, or Channel messages
  const targetMessage = channelPost || (
    incomingMsg && (incomingMsg.chat?.type === 'group' || incomingMsg.chat?.type === 'supergroup')
      ? incomingMsg
      : null
  );

  if (!targetMessage) {
    return;
  }

  const chatId = targetMessage.chat.id;
  const messageId = targetMessage.message_id;
  const chatType = targetMessage.chat?.type || (channelPost ? 'channel' : 'group');
  const chatTitle = targetMessage.chat?.title || `Chat ${chatId}`;
  const sender = targetMessage.from?.username
    ? `@${targetMessage.from.username}`
    : targetMessage.from?.first_name || chatTitle;

  const chosenEmoji = pickRandomReaction(config.reactions);
  const tStart = performance.now();

  // Retry once after 600ms if BadRequest occurs (e.g., "message to react not found" on brand new posts)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await setTelegramMessageReaction(
        token,
        chatId,
        messageId,
        chosenEmoji,
        Boolean(config.isBig)
      );

      if (res.ok) {
        const durationMs = Math.round((performance.now() - tStart) * 10) / 10;
        logger.addLog(
          'reaction',
          'success',
          `${chosenEmoji} Reacted in ${chatTitle} (${chatType}) to msg #${messageId} (${durationMs}ms)`,
          {
            user: sender,
            userId: targetMessage.from?.id,
            chatId,
            messageId,
            emoji: chosenEmoji,
            chatType,
            input: targetMessage.text || targetMessage.caption || '[media/post]',
            result: chosenEmoji,
            durationMs,
            opType: 'reaction',
          }
        );
        return;
      }

      const errCode = res.error_code;
      const errDesc = res.description || 'Unknown Telegram error';

      if (errCode === 400 && attempt === 0) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }

      if (errCode === 403) {
        logger.addLog(
          'reaction',
          'warn',
          `🚫 বট এই চ্যাটে (${chatTitle}) reaction দেওয়ার অনুমতি পায়নি: ${errDesc}। বটকে Admin বানানো আছে কিনা চেক করুন।`,
          { user: sender, chatId, messageId, emoji: chosenEmoji, chatType, error: errDesc, opType: 'reaction' }
        );
        return;
      }

      logger.addLog(
        'reaction',
        'warn',
        `⚠️ Reaction failed in ${chatTitle} (msg #${messageId}): ${errDesc} — নিশ্চিত করুন বট এই চ্যাটে Admin কিনা (চ্যানেলে 'Post Messages' রাইট প্রয়োজন)।`,
        { user: sender, chatId, messageId, emoji: chosenEmoji, chatType, error: errDesc, opType: 'reaction' }
      );
      return;
    } catch (err: any) {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      logger.addLog('reaction', 'error', `❌ Unexpected reaction error: ${err?.message || err}`, {
        user: sender,
        chatId,
        messageId,
        emoji: chosenEmoji,
        error: err?.message,
        opType: 'reaction',
      });
      return;
    }
  }
}

// -------------------------------------------------------------
// Long Polling Controller (No Webhook Required!)
// -------------------------------------------------------------

interface PollingWorker {
  token: string;
  botInfo: BotInfo;
  isActive: boolean;
  offset: number;
  totalUpdates: number;
  startedAt: string;
}

let activeWorker: PollingWorker | null = null;
let pollLoopTimeout: NodeJS.Timeout | null = null;

export function getActiveWorkerStatus() {
  if (!activeWorker || !activeWorker.isActive) {
    return { isRunning: false };
  }
  return {
    isRunning: true,
    botInfo: activeWorker.botInfo,
    startedAt: activeWorker.startedAt,
    totalUpdates: activeWorker.totalUpdates,
  };
}

export async function stopBotPolling() {
  if (pollLoopTimeout) {
    clearTimeout(pollLoopTimeout);
    pollLoopTimeout = null;
  }
  if (activeWorker) {
    const username = activeWorker.botInfo.username;
    activeWorker.isActive = false;
    activeWorker = null;
    logger.addLog('system', 'warn', `⏹️ Stopped bot polling for @${username}`);
  }
  return { ok: true, message: 'Bot polling stopped' };
}

export async function startBotPolling(
  token: string,
  config?: Partial<BotRuntimeConfig>
): Promise<{ ok: boolean; botInfo?: BotInfo; description?: string }> {
  // Stop existing polling first
  await stopBotPolling();

  logger.addLog('system', 'info', 'Connecting to Telegram servers via Long Polling...');

  // Verify token
  const infoRes = await getBotInfo(token);
  if (!infoRes.ok || !infoRes.result) {
    logger.addLog('system', 'error', `Authentication failed: ${infoRes.description || 'Invalid token'}`);
    return { ok: false, description: infoRes.description || 'Invalid bot token' };
  }

  const botInfo = infoRes.result;
  setBotConfig(token, {
    botType: config?.botType || 'calculator',
    reactions: config?.reactions,
    isBig: config?.isBig,
    botUsername: botInfo.username,
  });

  // Clear any existing webhook so long polling works without conflict
  logger.addLog('system', 'info', `Removing any old webhook conflicts on @${botInfo.username}...`);
  const delRes = await deleteBotWebhook(token);
  if (!delRes.ok) {
    logger.addLog('system', 'warn', `Notice on deleteWebhook: ${delRes.description}`);
  } else {
    logger.addLog('system', 'success', 'Webhook disabled. Switched to direct Long Polling mode.');
  }

  // Set up active worker
  activeWorker = {
    token,
    botInfo,
    isActive: true,
    offset: 0,
    totalUpdates: 0,
    startedAt: new Date().toLocaleTimeString(),
  };

  const activeConfig = getBotConfig(token);
  logger.addLog(
    'system',
    'success',
    `🚀 Bot @${botInfo.username} is now ONLINE in ${activeConfig.botType === 'reaction' ? 'Reaction' : 'Calculator'} mode!`
  );

  // Start loop
  runPollingLoop();

  return { ok: true, botInfo };
}

async function runPollingLoop() {
  if (!activeWorker || !activeWorker.isActive) return;

  const currentWorker = activeWorker;
  const token = currentWorker.token;

  try {
    const params = new URLSearchParams({
      offset: String(currentWorker.offset),
      timeout: '25', // Long polling wait up to 25 seconds
      allowed_updates: JSON.stringify(['message', 'callback_query', 'channel_post']),
    });

    const response = await fetch(`${TELEGRAM_API_BASE}/bot${token}/getUpdates?${params.toString()}`);
    const data = await response.json();

    if (!activeWorker || !activeWorker.isActive || activeWorker.token !== token) {
      return; // stopped
    }

    if (data.ok && Array.isArray(data.result)) {
      const updates = data.result;

      for (const update of updates) {
        currentWorker.offset = update.update_id + 1;
        currentWorker.totalUpdates += 1;

        // Process message or button click asynchronously
        processTelegramUpdate(token, update).catch((err) => {
          logger.addLog('telegram', 'error', `Update processing error: ${err?.message || err}`);
        });
      }
    } else if (!data.ok) {
      logger.addLog('telegram', 'error', `Telegram getUpdates returned: ${data.description}`);
      // If unauthorized, stop polling
      if (data.error_code === 401) {
        logger.addLog('system', 'error', 'Token is unauthorized/invalid. Stopping bot.');
        stopBotPolling();
        return;
      }
    }
  } catch (err: any) {
    // Timeout or network glitch
    if (activeWorker && activeWorker.isActive) {
      // Don't flood logs on normal aborts, only if worker still wants to run
      console.warn('Long polling network glitch (retrying):', err?.message);
    }
  }

  // Next iteration
  if (activeWorker && activeWorker.isActive) {
    pollLoopTimeout = setTimeout(runPollingLoop, 500);
  }
}
