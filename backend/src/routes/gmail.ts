import express, { Request, Response } from 'express';
import { connectGmail, disconnectGmail, getGmailStatus } from '../lib/gmailSync';

const router = express.Router();

/**
 * POST /api/gmail/connect
 * Connect a new Gmail account with IMAP
 */
router.post('/connect', async (req: Request, res: Response) => {
    try {
        const { email, appPassword } = req.body;

        if (!email || !appPassword) {
            return res.status(400).json({ error: 'Email and app password are required' });
        }

        console.log(`[Gmail API] Connecting: ${email}`);
        const result = await connectGmail(email, appPassword);

        if (result.success) {
            res.json({ success: true, email });
        } else {
            res.status(400).json({ success: false, error: result.error });
        }
    } catch (error) {
        console.error('[Gmail API] Connect error:', error);
        res.status(500).json({
            error: error instanceof Error ? error.message : 'Failed to connect',
        });
    }
});

/**
 * GET /api/gmail/status
 * Get status of all Gmail connections
 */
router.get('/status', (req: Request, res: Response) => {
    const status = getGmailStatus();
    res.json(status);
});

/**
 * DELETE /api/gmail/disconnect/:email
 * Disconnect a specific Gmail account
 */
router.delete('/disconnect/:email', async (req: Request, res: Response) => {
    try {
        const { email } = req.params;
        await disconnectGmail(email);
        res.json({ success: true });
    } catch (error) {
        console.error('[Gmail API] Disconnect error:', error);
        res.status(500).json({
            error: error instanceof Error ? error.message : 'Failed to disconnect',
        });
    }
});

/**
 * DELETE /api/gmail/disconnect
 * Disconnect a Gmail account (email in body for backwards compatibility)
 */
router.delete('/disconnect', async (req: Request, res: Response) => {
    try {
        const { email } = req.body;
        if (email) {
            await disconnectGmail(email);
        }
        res.json({ success: true });
    } catch (error) {
        console.error('[Gmail API] Disconnect error:', error);
        res.status(500).json({
            error: error instanceof Error ? error.message : 'Failed to disconnect',
        });
    }
});

export default router;
