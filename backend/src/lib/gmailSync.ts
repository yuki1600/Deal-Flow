import Imap from 'imap';
import { simpleParser, ParsedMail } from 'mailparser';
import fs from 'fs/promises';
import path from 'path';
import prisma from './db';
import { extractTextFromFile } from './textExtractor';
import { extractDealFromText } from './llm';
import { getIO } from './socket';

interface GmailAccount {
    email: string;
    appPassword: string;
}

interface GmailConnection {
    email: string;
    imap: Imap;
    connected: boolean;
    pollInterval?: NodeJS.Timeout;
}

// Store multiple connections
const connections: Map<string, GmailConnection> = new Map();

const CONFIG_FILE = path.join(__dirname, '../../gmail-config.json');
const UPLOADS_DIR = path.join(__dirname, '../../uploads');
const POLL_INTERVAL_MS = 5000; // Check every 5 seconds

// Load saved config (now an array)
async function loadConfig(): Promise<GmailAccount[]> {
    try {
        const data = await fs.readFile(CONFIG_FILE, 'utf-8');
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
            return parsed;
        } else if (parsed.email) {
            return [parsed];
        }
        return [];
    } catch {
        return [];
    }
}

// Save config (array of accounts)
async function saveConfig(accounts: GmailAccount[]): Promise<void> {
    if (accounts.length > 0) {
        await fs.writeFile(CONFIG_FILE, JSON.stringify(accounts, null, 2));
    } else {
        try {
            await fs.unlink(CONFIG_FILE);
        } catch { }
    }
}

// Process email attachment
async function processAttachment(filename: string, content: Buffer, emailFrom: string, emailSubject: string): Promise<void> {
    try {
        await fs.mkdir(UPLOADS_DIR, { recursive: true });

        const uniqueName = `${Date.now()}-${filename}`;
        const filePath = path.join(UPLOADS_DIR, uniqueName);
        await fs.writeFile(filePath, content);

        console.log(`[Gmail] Saved attachment: ${filename}`);

        const deal = await prisma.deal.create({
            data: {
                companyName: filename.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
                summary: 'Processing email attachment...',
                sourceDocuments: JSON.stringify([{
                    name: filename,
                    type: 'email-attachment',
                    path: filePath,
                }]),
                emailFrom,
                emailSubject,
                isProcessing: true,
                status: 'Review',
                processedAt: new Date(),
            },
        });

        console.log(`[Gmail] Created placeholder deal: ${deal.id}`);
        getIO()?.emit('deal:processing_start', { companyName: deal.companyName });
        processFileAsync(deal.id, filePath);
    } catch (error) {
        console.error('[Gmail] Error processing attachment:', error);
    }
}

// Async file processing
async function processFileAsync(dealId: string, filePath: string): Promise<void> {
    try {
        const extraction = await extractTextFromFile(filePath);

        if (!extraction.success || !extraction.text || extraction.text.length < 10) {
            await prisma.deal.update({
                where: { id: dealId },
                data: {
                    summary: 'Failed to extract text from document.',
                    isProcessing: false,
                },
            });
            return;
        }

        const dealData = await extractDealFromText(extraction.text);

        await prisma.deal.update({
            where: { id: dealId },
            data: {
                companyName: dealData.companyName || 'Unknown Company',
                website: dealData.website,
                stage: dealData.stage,
                yearFounded: dealData.yearFounded,
                country: dealData.country,
                theme: dealData.theme,
                fundingRequested: dealData.fundingRequested,
                summary: dealData.summary,
                isProcessing: false,
            },
        });

        console.log(`[Gmail] Processed deal: ${dealData.companyName}`);
        getIO()?.emit('deal:processing_complete', { success: true, dealId });
    } catch (error) {
        console.error('[Gmail] Error processing file:', error);
        await prisma.deal.update({
            where: { id: dealId },
            data: {
                summary: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
                isProcessing: false,
            },
        });
        getIO()?.emit('deal:processing_complete', { success: false, dealId, error: error instanceof Error ? error.message : 'Unknown error' });
    }
}

// Parse and process new email
function processEmail(stream: any): void {
    simpleParser(stream, async (err, parsed: ParsedMail) => {
        if (err) {
            console.error('[Gmail] Parse error:', err);
            return;
        }

        console.log(`[Gmail] New email from: ${parsed.from?.text}`);
        console.log(`[Gmail] Subject: ${parsed.subject}`);

        const emailFrom = parsed.from?.text || 'Unknown';
        const emailSubject = parsed.subject || 'No subject';

        if (parsed.attachments && parsed.attachments.length > 0) {
            for (const attachment of parsed.attachments) {
                const ext = attachment.filename?.toLowerCase().split('.').pop();
                if (ext && ['pdf', 'docx', 'doc', 'pptx', 'ppt'].includes(ext)) {
                    console.log(`[Gmail] Found attachment: ${attachment.filename}`);
                    await processAttachment(
                        attachment.filename || 'unknown.pdf',
                        attachment.content,
                        emailFrom,
                        emailSubject
                    );
                }
            }
        } else {
            console.log('[Gmail] No relevant attachments in this email');
        }
    });
}

// Check for unseen emails (used by both IDLE and polling)
function checkForUnseenEmails(imap: Imap, email: string): void {
    if (!imap || imap.state !== 'authenticated') {
        console.log(`[Gmail] Cannot check emails - not authenticated for ${email}`);
        return;
    }

    imap.search(['UNSEEN'], (searchErr, results) => {
        if (searchErr) {
            console.error(`[Gmail] Search error for ${email}:`, searchErr);
            return;
        }

        if (!results || results.length === 0) {
            return; // No unseen emails, silent return
        }

        console.log(`[Gmail] Found ${results.length} unseen email(s) for ${email}`);
        const fetch = imap.fetch(results, { bodies: '', markSeen: true });

        fetch.on('message', (msg) => {
            msg.on('body', (stream) => {
                processEmail(stream);
            });
        });

        fetch.once('error', (err) => {
            console.error(`[Gmail] Fetch error for ${email}:`, err);
        });
    });
}

// Connect a single Gmail account
export async function connectGmail(email: string, appPassword: string): Promise<{ success: boolean; error?: string }> {
    try {
        // Check if already connected
        if (connections.has(email)) {
            return { success: false, error: 'This account is already connected' };
        }

        return new Promise((resolve) => {
            const imap = new Imap({
                user: email,
                password: appPassword,
                host: 'imap.gmail.com',
                port: 993,
                tls: true,
                tlsOptions: { rejectUnauthorized: false },
                keepalive: true, // Keep connection alive
            });

            imap.once('ready', () => {
                console.log(`[Gmail] IMAP connected: ${email}`);

                imap.openBox('INBOX', false, async (err) => {
                    if (err) {
                        console.error(`[Gmail] Error opening inbox for ${email}:`, err);
                        resolve({ success: false, error: 'Failed to open inbox' });
                        return;
                    }

                    console.log(`[Gmail] Inbox opened for ${email}, watching for new emails...`);

                    // Watch for new emails via IDLE
                    imap.on('mail', () => {
                        console.log(`[Gmail] New email notification (IDLE) for ${email}`);
                        checkForUnseenEmails(imap, email);
                    });

                    // Set up polling as backup (every 30 seconds)
                    const pollInterval = setInterval(() => {
                        if (imap.state === 'authenticated') {
                            console.log(`[Gmail] Polling for new emails: ${email}`);
                            checkForUnseenEmails(imap, email);
                        }
                    }, POLL_INTERVAL_MS);

                    // Store connection with poll interval
                    connections.set(email, { email, imap, connected: true, pollInterval });

                    // Save to config
                    const config = await loadConfig();
                    if (!config.find(a => a.email === email)) {
                        config.push({ email, appPassword });
                        await saveConfig(config);
                    }

                    // Check for existing unseen emails immediately
                    console.log(`[Gmail] Initial check for unseen emails: ${email}`);
                    checkForUnseenEmails(imap, email);

                    resolve({ success: true });
                });
            });

            imap.once('error', (err: Error) => {
                console.error(`[Gmail] IMAP error for ${email}:`, err);
                const conn = connections.get(email);
                if (conn?.pollInterval) {
                    clearInterval(conn.pollInterval);
                }
                connections.delete(email);
                resolve({ success: false, error: err.message });
            });

            imap.once('end', () => {
                console.log(`[Gmail] IMAP connection ended for ${email}`);
                const conn = connections.get(email);
                if (conn) {
                    conn.connected = false;
                    if (conn.pollInterval) {
                        clearInterval(conn.pollInterval);
                    }
                }
            });

            imap.connect();
        });
    } catch (error) {
        console.error(`[Gmail] Connection error for ${email}:`, error);
        return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
}

// Disconnect a specific Gmail account
export async function disconnectGmail(email: string): Promise<void> {
    const conn = connections.get(email);
    if (conn) {
        if (conn.pollInterval) {
            clearInterval(conn.pollInterval);
        }
        conn.imap.end();
        connections.delete(email);
    }

    // Remove from config
    const config = await loadConfig();
    const filtered = config.filter(a => a.email !== email);
    await saveConfig(filtered);

    console.log(`[Gmail] Disconnected: ${email}`);
}

// Disconnect all Gmail accounts
export async function disconnectAllGmail(): Promise<void> {
    for (const [email, conn] of connections) {
        if (conn.pollInterval) {
            clearInterval(conn.pollInterval);
        }
        conn.imap.end();
    }
    connections.clear();
    await saveConfig([]);
    console.log('[Gmail] Disconnected all accounts');
}

// Get status of all connections
export function getGmailStatus(): { accounts: Array<{ email: string; connected: boolean }> } {
    const accounts = Array.from(connections.values()).map(c => ({
        email: c.email,
        connected: c.connected,
    }));
    return { accounts };
}

// Force check all accounts now
export function forceCheckAllAccounts(): void {
    for (const [email, conn] of connections) {
        if (conn.connected && conn.imap.state === 'authenticated') {
            console.log(`[Gmail] Force checking: ${email}`);
            checkForUnseenEmails(conn.imap, email);
        }
    }
}

// Auto-connect on startup if config exists
export async function initGmailSync(): Promise<void> {
    const config = await loadConfig();
    if (config.length > 0) {
        console.log(`[Gmail] Found ${config.length} saved account(s), reconnecting...`);
        for (const account of config) {
            await connectGmail(account.email, account.appPassword);
        }
    }
}
