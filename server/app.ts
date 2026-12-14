import express from 'express';
import dotenv from 'dotenv';
import {
  getBotInfo,
  startBotPolling,
  stopBotPolling,
  getActiveWorkerStatus,
  setBotWebhook,
  deleteBotWebhook,
  processTelegramUpdate,
  setBotConfig,
  getBotConfig,
  BotType,
} from './telegram.js';
import { logger } from './logger.js';
import { safeEvaluate } from './calculator.js';
import { DEFAULT_REACTIONS, pickRandomReaction, buildReactionStartPayload } from './reaction.js';
import { generateCalculatorBotJs, generateReactionBotJs } from './codeGenerator.js';

dotenv.config();

export const app = express();

// Parse JSON and form bodies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Helper to determine public base URL (supports Vercel, Cloud Run, custom domains)
export function getBaseUrl(req: express.Request): string {
  const forwardedHost = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim();
  const requestHost = forwardedHost || req.get('host');
  if (requestHost && !requestHost.startsWith('localhost') && !requestHost.startsWith('127.0.0.1')) {
    const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
    return `${proto}://${requestHost}`.replace(/\/$/, '');
  }

  // If VERCEL_URL is provided by Vercel
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`.replace(/\/$/, '');
  }

  // If APP_URL is provided by AI Studio / Cloud Run
  if (process.env.APP_URL && process.env.APP_URL.startsWith('http')) {
    return process.env.APP_URL.replace(/\/$/, '');
  }

  // Fallback local URL
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
  return `${proto}://${requestHost || 'localhost:3000'}`.replace(/\/$/, '');
}

// -------------------------------------------------------------
// API Endpoints (Vercel & Node.js Universal)
// -------------------------------------------------------------

// 1. System Info
app.get('/api/system/info', (req, res) => {
  const baseUrl = getBaseUrl(req);
  const isVercel = Boolean(process.env.VERCEL || req.headers['x-vercel-id']);
  res.json({
    status: 'online',
    isVercel,
    baseUrl,
    timestamp: new Date().toISOString(),
  });
});

// 2. Verify Bot Token
app.post('/api/bot/verify', async (req, res) => {
  const { token } = req.body;
  if (!token || typeof token !== 'string' || !token.includes(':')) {
    res.status(400).json({
      ok: false,
      description: 'Invalid token format. A Telegram token usually looks like: 123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ',
    });
    return;
  }

  const cleanToken = token.trim();
  const botInfo = await getBotInfo(cleanToken);

  if (!botInfo.ok) {
    res.status(400).json(botInfo);
    return;
  }

  res.json(botInfo);
});

// 3. Start Bot (Smart Mode: Webhook for Vercel, Polling for Node Server)
app.post('/api/bot/start', async (req, res) => {
  const { token, mode, targetUrl, botType = 'calculator', reactions, isBig } = req.body;
  if (!token || typeof token !== 'string') {
    res.status(400).json({ ok: false, description: 'Token is required' });
    return;
  }

  const cleanToken = token.trim();
  const normalizedType: BotType = botType === 'reaction' ? 'reaction' : 'calculator';
  const isVercel = Boolean(process.env.VERCEL || req.headers['x-vercel-id'] || mode === 'webhook');

  // Verify token first
  const verifyRes = await getBotInfo(cleanToken);
  if (!verifyRes.ok || !verifyRes.result) {
    res.status(400).json({ ok: false, description: verifyRes.description || 'Invalid token' });
    return;
  }

  const botInfo = verifyRes.result;
  setBotConfig(cleanToken, {
    botType: normalizedType,
    reactions: Array.isArray(reactions) && reactions.length > 0 ? reactions : DEFAULT_REACTIONS,
    isBig: Boolean(isBig),
    botUsername: botInfo.username,
  });

  // On Vercel: Use Webhook mode (Vercel serverless functions cannot run infinite polling loops)
  if (isVercel) {
    const baseUrl = targetUrl ? targetUrl.replace(/\/$/, '') : getBaseUrl(req);
    const webhookUrl = `${baseUrl}/api/webhook/${cleanToken}`;

    logger.addLog('system', 'info', `Configuring Vercel Serverless Webhook on @${botInfo.username}...`);
    const webhookRes = await setBotWebhook(cleanToken, webhookUrl);

    if (!webhookRes.ok) {
      logger.addLog('system', 'error', `Failed to set webhook: ${webhookRes.description}`);
      res.status(400).json({
        ok: false,
        description: webhookRes.description || 'Failed to set Telegram webhook on Vercel',
      });
      return;
    }

    logger.addLog('system', 'success', `🚀 Bot @${botInfo.username} active in Vercel Webhook (${normalizedType}) mode!`, {
      user: `@${botInfo.username}`,
      opType: 'system',
    });

    res.json({
      ok: true,
      mode: 'webhook',
      botType: normalizedType,
      message: 'Bot activated successfully in Vercel Serverless Webhook mode!',
      webhookUrl,
      botInfo,
      directTelegramLink: botInfo.username ? `https://t.me/${botInfo.username}` : null,
    });
    return;
  }

  // On Node.js / Local / AI Studio: Use Long Polling
  const pollResult = await startBotPolling(cleanToken, {
    botType: normalizedType,
    reactions: Array.isArray(reactions) && reactions.length > 0 ? reactions : DEFAULT_REACTIONS,
    isBig: Boolean(isBig),
  });
  if (!pollResult.ok) {
    res.status(400).json(pollResult);
    return;
  }

  res.json({
    ok: true,
    mode: 'polling',
    botType: normalizedType,
    message: 'Bot started polling Telegram successfully!',
    botInfo: pollResult.botInfo,
    directTelegramLink: pollResult.botInfo?.username ? `https://t.me/${pollResult.botInfo.username}` : null,
  });
});

// Start Web Session & Clear Webhook
app.post('/api/bot/start-session', async (req, res) => {
  const { token, botInfo, botType = 'calculator', reactions, isBig } = req.body;
  if (!token) {
    res.status(400).json({ ok: false, error: 'Token is required' });
    return;
  }
  const cleanToken = token.trim();
  const normalizedType: BotType = botType === 'reaction' ? 'reaction' : 'calculator';
  const activeReactions = Array.isArray(reactions) && reactions.length > 0 ? reactions : DEFAULT_REACTIONS;

  setBotConfig(cleanToken, {
    botType: normalizedType,
    reactions: activeReactions,
    isBig: Boolean(isBig),
    botUsername: botInfo?.username,
  });

  await deleteBotWebhook(cleanToken);
  const modeLabel = normalizedType === 'reaction' ? 'Reaction Bot' : 'Calculator Bot';
  logger.addLog(
    'system',
    'success',
    `🌐 Web session active (${modeLabel})! Bot @${botInfo?.username || modeLabel} is running live as long as this page is open.`,
    {
      user: botInfo?.username ? `@${botInfo.username}` : 'Web Session',
      opType: 'system',
    }
  );
  res.json({ ok: true, message: 'Web session started', botType: normalizedType });
});

// Browser-Driven Poll (Runs continuously while user is on this webpage)
app.post('/api/bot/poll', async (req, res) => {
  const { token, offset, botType, reactions, isBig, botUsername } = req.body;
  if (!token) {
    res.status(400).json({ ok: false, error: 'Token is required' });
    return;
  }

  const cleanToken = token.trim();
  if (botType) {
    setBotConfig(cleanToken, {
      botType: botType === 'reaction' ? 'reaction' : 'calculator',
      reactions: Array.isArray(reactions) && reactions.length > 0 ? reactions : undefined,
      isBig: typeof isBig === 'boolean' ? isBig : undefined,
      botUsername,
    });
  }
  const activeConfig = getBotConfig(cleanToken);

  try {
    const params = new URLSearchParams({
      offset: String(offset || 0),
      timeout: '12',
      allowed_updates: JSON.stringify(['message', 'callback_query', 'channel_post']),
    });

    const response = await fetch(`https://api.telegram.org/bot${cleanToken}/getUpdates?${params.toString()}`);
    const data = await response.json();

    if (data.ok && Array.isArray(data.result)) {
      for (const update of data.result) {
        processTelegramUpdate(cleanToken, update, activeConfig).catch((err) => {
          logger.addLog('telegram', 'error', `Update processing error: ${err?.message || err}`);
        });
      }
      res.json({ ok: true, updates: data.result });
      return;
    }

    res.json({ ok: false, description: data.description || 'Failed to fetch updates' });
  } catch (err: any) {
    res.json({ ok: false, description: err?.message || 'Polling request failed' });
  }
});

// 4. Set Webhook Explicitly (For Vercel or any cloud hosting)
app.post('/api/bot/set-webhook', async (req, res) => {
  const { token, targetUrl } = req.body;
  if (!token) {
    res.status(400).json({ ok: false, description: 'Token is required' });
    return;
  }

  const cleanToken = token.trim();
  const baseUrl = targetUrl ? targetUrl.replace(/\/$/, '') : getBaseUrl(req);
  const webhookUrl = `${baseUrl}/api/webhook/${cleanToken}`;

  const botInfo = await getBotInfo(cleanToken);
  const setResult = await setBotWebhook(cleanToken, webhookUrl);

  if (setResult.ok) {
    logger.addLog('system', 'success', `Webhook registered at: ${webhookUrl}`);
  } else {
    logger.addLog('system', 'error', `Webhook failed: ${setResult.description}`);
  }

  res.json({
    ok: setResult.ok,
    webhookUrl,
    botInfo: botInfo.result,
    result: setResult,
  });
});

// 5. Telegram Webhook Receiver (Essential for Vercel Serverless Hosting)
app.post('/api/webhook/:token', async (req, res) => {
  const { token } = req.params;
  // Always return 200 OK immediately so Telegram doesn't retry
  res.sendStatus(200);

  try {
    await processTelegramUpdate(token, req.body);
  } catch (err) {
    console.error(`[Webhook Error for bot ${token.slice(0, 8)}...]:`, err);
  }
});

app.get('/api/webhook/:token', (_req, res) => {
  res.send('<h1>✅ Telegram Calculator Webhook Receiver is Active!</h1><p>Ready to receive updates.</p>');
});

// 6. Stop Bot
app.post('/api/bot/stop', async (req, res) => {
  const { botInfo } = req.body || {};
  const username = botInfo?.username || 'Calculator Bot';
  logger.addLog('system', 'warn', `🛑 বট থামানো হয়েছে: @${username} (Bot stopped by user)`, {
    user: `@${username}`,
    opType: 'system',
  });
  const result = await stopBotPolling();
  res.json(result);
});

// Stop Web Session
app.post('/api/bot/stop-session', async (req, res) => {
  const { botInfo } = req.body || {};
  const username = botInfo?.username || 'Calculator Bot';
  logger.addLog('system', 'warn', `🛑 বট থামানো হয়েছে: @${username} (Web session stopped by user)`, {
    user: `@${username}`,
    opType: 'system',
  });
  await stopBotPolling();
  res.json({ ok: true, message: 'Web session stopped' });
});

// 7. Bot Status
app.get('/api/bot/status', (req, res) => {
  const status = getActiveWorkerStatus();
  const isVercel = Boolean(process.env.VERCEL || req.headers['x-vercel-id']);
  res.json({ ...status, isVercel });
});

// 8. Logs API
app.get('/api/logs', (req, res) => {
  const since = req.query.since ? Number(req.query.since) : undefined;
  const limit = req.query.limit ? Number(req.query.limit) : 100;
  const category = req.query.category as string | undefined;
  const level = req.query.level as string | undefined;
  const logs = logger.getLogs(since, limit, category, level);
  const stats = logger.getStats();
  res.json({ logs, stats });
});

// 9. Telemetry Stats
app.get('/api/logs/stats', (_req, res) => {
  res.json(logger.getStats());
});

// 10. SSE Stream
app.get('/api/logs/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  res.write(`data: ${JSON.stringify({ type: 'init', stats: logger.getStats() })}\n\n`);

  const unsubscribe = logger.subscribe((entry) => {
    res.write(`data: ${JSON.stringify({ type: 'log', entry, stats: logger.getStats() })}\n\n`);
  });

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 15000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

// 11. Clear Logs
app.post('/api/logs/clear', (_req, res) => {
  logger.clearLogs();
  res.json({ ok: true, message: 'Logs cleared', stats: logger.getStats() });
});

// 12. Test Traffic Generator
app.post('/api/logs/test', (req, res) => {
  const botType: BotType = req.body?.botType === 'reaction' ? 'reaction' : 'calculator';
  const reactions: string[] = Array.isArray(req.body?.reactions) && req.body.reactions.length > 0
    ? req.body.reactions
    : DEFAULT_REACTIONS;

  if (botType === 'reaction') {
    const sampleChats = ['Tech Community BD', 'Dev Channel', 'Crypto News', 'Friends Group'];
    const samplePosts = ['নতুন আপডেট চলে এসেছে!', 'Check out this release 🚀', 'সবাইকে শুভেচ্ছা', 'Good morning everyone!'];
    const chatTitle = sampleChats[Math.floor(Math.random() * sampleChats.length)];
    const postText = samplePosts[Math.floor(Math.random() * samplePosts.length)];
    const emoji = pickRandomReaction(reactions);
    const msgId = Math.floor(1000 + Math.random() * 9000);
    const durationMs = Math.round((12 + Math.random() * 25) * 10) / 10;

    logger.addLog('reaction', 'success', `${emoji} Reacted in ${chatTitle} (channel) to msg #${msgId} (${durationMs}ms)`, {
      user: chatTitle,
      chatId: -1001000000000 - Math.floor(Math.random() * 999999),
      messageId: msgId,
      emoji,
      chatType: 'channel',
      input: postText,
      result: emoji,
      durationMs,
      opType: 'reaction',
    });

    res.json({ ok: true, botType: 'reaction', emoji, chatTitle });
    return;
  }

  const sampleUsers = ['@alex_dev', '@sarah_k', '@rahim_99', '@tanvir_pro', '@math_lover'];
  const sampleExpressions = ['25 * 4 + 10', 'sqrt(144) + 2^4', '20% of 850', '1200 / (15 + 5)', '২৫ * ৪ + ১০'];
  const user = sampleUsers[Math.floor(Math.random() * sampleUsers.length)];
  const expr = (req.body?.expression as string) || sampleExpressions[Math.floor(Math.random() * sampleExpressions.length)];

  const tStart = performance.now();
  const evalRes = safeEvaluate(expr);
  const durationMs = Math.round((performance.now() - tStart) * 10) / 10;

  logger.addLog('telegram', 'info', `📥 Message from ${user}: "${expr}"`, {
    user,
    userId: Math.floor(100000000 + Math.random() * 900000000),
    chatId: Math.floor(100000000 + Math.random() * 900000000),
    rawText: expr,
    input: expr,
    opType: 'arithmetic',
  });

  if (evalRes.success && evalRes.result !== undefined) {
    logger.addLog('calc', 'success', `🧮 Evaluated: "${expr}" = ${evalRes.result} (${durationMs}ms)`, {
      user,
      input: expr,
      result: evalRes.result,
      durationMs,
      opType: expr.includes('%') ? 'percentage' : expr.includes('sqrt') ? 'root' : 'arithmetic',
    });
  }

  res.json({ ok: true, expr, result: evalRes.result, user });
});

// 13. Simulator Endpoint
app.post('/api/bot/simulate', (req, res) => {
  const { text, botType = 'calculator', reactions, botUsername } = req.body;
  if (!text || typeof text !== 'string') {
    res.json({ success: false, error: 'Message text is required' });
    return;
  }

  const clean = text.trim();

  if (botType === 'reaction') {
    if (clean === '/start' || clean === '/help') {
      const { caption, groupUrl, channelUrl } = buildReactionStartPayload(botUsername, 'Friend');
      logger.addLog('telegram', 'info', `[Web Simulator] /start sent to Reaction Bot`, {
        user: 'Web Simulator',
        rawText: clean,
        opType: 'command',
      });
      res.json({
        success: true,
        type: 'reaction_start',
        message: caption.replace(/<[^>]+>/g, ''),
        buttons: [
          { text: '➕ Add to Group', url: groupUrl },
          { text: '📢 Add to Channel', url: channelUrl },
        ],
      });
      return;
    }

    const emoji = pickRandomReaction(Array.isArray(reactions) ? reactions : DEFAULT_REACTIONS);
    logger.addLog('reaction', 'success', `[Web Simulator] ${emoji} Auto-reacted to "${clean}"`, {
      user: 'Web Simulator',
      input: clean,
      result: emoji,
      emoji,
      chatType: 'channel',
      durationMs: 1.2,
      opType: 'reaction',
    });

    res.json({
      success: true,
      type: 'reaction',
      input: clean,
      emoji,
      message: `${emoji} Reacted to message`,
    });
    return;
  }

  logger.addLog('calc', 'info', `[Web Simulator] Testing math expression: "${clean}"`, {
    user: 'Web Simulator',
    rawText: clean,
    input: clean,
    opType: 'arithmetic',
  });

  if (clean === '/start' || clean === '/help' || clean === '/calc') {
    res.json({
      success: true,
      type: 'command',
      message: '👋 Welcome to Calculator Bot! Type any math equation (e.g. 25 * 4 + 10) or use the keypad.',
      display: '0',
    });
    return;
  }

  const tStart = performance.now();
  const evalRes = safeEvaluate(clean.replace('/calc ', ''));
  const durationMs = Math.round((performance.now() - tStart) * 10) / 10;

  if (evalRes.success && evalRes.result !== undefined) {
    logger.addLog('calc', 'success', `[Web Simulator] Calculated: "${clean}" = ${evalRes.result} (${durationMs}ms)`, {
      user: 'Web Simulator',
      input: clean,
      result: evalRes.result,
      durationMs,
      opType: clean.includes('%') ? 'percentage' : clean.includes('sqrt') ? 'root' : 'arithmetic',
    });
    res.json({
      success: true,
      type: 'calculation',
      input: clean,
      result: evalRes.result,
      durationMs,
      message: `🧮 Result:\n${clean} = ${evalRes.result}`,
    });
  } else {
    logger.addLog('calc', 'warn', `[Web Simulator] Syntax error for "${clean}": ${evalRes.error}`, {
      user: 'Web Simulator',
      input: clean,
      error: evalRes.error,
      opType: 'arithmetic',
    });
    res.json({
      success: false,
      type: 'error',
      input: clean,
      error: evalRes.error || 'Invalid math expression',
      message: `⚠️ Could not calculate: ${evalRes.error || 'Invalid expression'}`,
    });
  }
});

// 14. Code Download
app.get('/api/bot/code', (req, res) => {
  const token = (req.query.token as string) || 'YOUR_BOT_TOKEN_HERE';
  const botType: BotType = req.query.botType === 'reaction' ? 'reaction' : 'calculator';
  const reactionsParam = typeof req.query.reactions === 'string' && req.query.reactions.trim()
    ? req.query.reactions.split(',').map((s) => s.trim()).filter(Boolean)
    : DEFAULT_REACTIONS;
  const isBig = req.query.isBig === 'true';

  const code = botType === 'reaction'
    ? generateReactionBotJs(token, reactionsParam, isBig)
    : generateCalculatorBotJs(token);

  const filename = botType === 'reaction' ? 'reaction-bot.js' : 'calculator-bot.js';

  if (req.query.download === 'true') {
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/javascript');
    res.send(code);
    return;
  }

  res.json({ code, filename, botType });
});
