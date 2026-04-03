import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import uploadsRouter from './routes/uploads';
import dealsRouter from './routes/deals';
import gmailRouter from './routes/gmail';
import { isLLMConfigured } from './lib/llm';
import { initGmailSync, getGmailStatus } from './lib/gmailSync';
import { setIO } from './lib/socket';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
    origin: (origin, callback) => {
        // Allow all localhost origins during development
        // Allow Cloudflare tunnel domains
        if (!origin ||
            origin.startsWith('http://localhost:') ||
            origin.endsWith('.trycloudflare.com')) {
            callback(null, true);
        } else {
            callback(null, false);
        }
    },
    credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files statically
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Health check
app.get('/health', (req, res) => {
    const gmailStatus = getGmailStatus();
    const isConnected = gmailStatus.accounts.length > 0 && gmailStatus.accounts[0].connected;
    res.json({
        status: 'ok',
        llmConfigured: isLLMConfigured(),
        gmailConnected: isConnected,
        timestamp: new Date().toISOString(),
    });
});

// Routes
app.use('/api/uploads', uploadsRouter);
app.use('/api/deals', dealsRouter);
app.use('/api/gmail', gmailRouter);

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error('Error:', err);
    res.status(err.status || 500).json({
        error: err.message || 'Internal server error',
    });
});

// Start server
const httpServer = createServer(app);
const io = new Server(httpServer, {
    cors: {
        origin: (origin, callback) => {
            if (!origin ||
                origin.startsWith('http://localhost:') ||
                origin.endsWith('.trycloudflare.com')) {
                callback(null, true);
            } else {
                callback(null, false);
            }
        },
        methods: ["GET", "POST"],
        credentials: true
    }
});

httpServer.listen(PORT, async () => {
    console.log(`\n🚀 Deal Flow Manager Backend`);
    console.log(`📍 Server running on http://localhost:${PORT}`);
    console.log(`🤖 LLM configured: ${isLLMConfigured() ? '✓' : '✗'}`);

    // Initialize Gmail sync
    await initGmailSync();
    const gmailStatus = getGmailStatus();
    const isConnected = gmailStatus.accounts.length > 0 && gmailStatus.accounts[0].connected;
    const email = gmailStatus.accounts.length > 0 ? gmailStatus.accounts[0].email : '';
    console.log(`📧 Gmail sync: ${isConnected ? '✓ ' + email : '✗ Not connected'}\n`);
});

setIO(io);

export default app;

