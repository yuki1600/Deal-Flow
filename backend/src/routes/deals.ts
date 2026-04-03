import express, { Request, Response } from 'express';
import prisma from '../lib/db';
import ExcelJS from 'exceljs';

const router = express.Router();

/**
 * GET /api/deals
 * Fetch deals with pagination, search, and sorting
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const page = parseInt(req.query.page as string) || 1;
        const pageSize = parseInt(req.query.pageSize as string) || 10;
        const search = req.query.search as string;
        const status = req.query.status as string;
        const sortBy = (req.query.sortBy as string) || 'processedAt';
        const sortOrder = (req.query.sortOrder as string) || 'desc';

        const skip = (page - 1) * pageSize;

        // Build where clause for search and status filter
        const where: any = {};
        if (search) {
            // SQLite LIKE is case-insensitive by default for ASCII
            where.OR = [
                { companyName: { contains: search } },
                { theme: { contains: search } },
                { country: { contains: search } },
            ];
        }
        if (status) {
            where.status = status;
        }

        // Get total count for pagination
        const total = await prisma.deal.count({ where });

        // Fetch deals
        const deals = await prisma.deal.findMany({
            where,
            skip,
            take: pageSize,
            orderBy: {
                [sortBy]: sortOrder,
            },
        });

        res.json({
            deals,
            pagination: {
                page,
                pageSize,
                total,
                totalPages: Math.ceil(total / pageSize),
            },
        });
    } catch (error) {
        console.error('Error fetching deals:', error);
        res.status(500).json({
            error: error instanceof Error ? error.message : 'Failed to fetch deals',
        });
    }
});

/**
 * GET /api/deals/metrics
 * Get deal metrics by status
 * NOTE: This must be defined BEFORE /:id routes to prevent "metrics" from matching as an id
 */
router.get('/metrics', async (req: Request, res: Response) => {
    try {
        const [total, active, closed, review] = await Promise.all([
            prisma.deal.count(),
            prisma.deal.count({ where: { status: 'Active' } }),
            prisma.deal.count({ where: { status: 'Closed' } }),
            prisma.deal.count({ where: { status: 'Review' } }),
        ]);

        res.json({
            total,
            active,
            closed,
            review,
        });
    } catch (error) {
        console.error('Error fetching metrics:', error);
        res.status(500).json({
            error: error instanceof Error ? error.message : 'Failed to fetch metrics',
        });
    }
});

/**
 * DELETE /api/deals/:id
 * Delete a specific deal
 */
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;

        await prisma.deal.delete({
            where: { id },
        });

        res.json({ success: true, message: 'Deal deleted successfully' });
    } catch (error) {
        console.error('Error deleting deal:', error);
        res.status(500).json({
            error: error instanceof Error ? error.message : 'Failed to delete deal',
        });
    }
});

/**
 * PATCH /api/deals/:id
 * Update deal status
 */
router.patch('/:id', async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (status && !['Active', 'Closed', 'Review'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status. Must be Active, Closed, or Review' });
        }

        const deal = await prisma.deal.update({
            where: { id },
            data: { status },
        });

        res.json({ success: true, deal });
    } catch (error) {
        console.error('Error updating deal:', error);
        res.status(500).json({
            error: error instanceof Error ? error.message : 'Failed to update deal',
        });
    }
});

/**
 * GET /api/deals/export
 * Export all deals to Excel with hyperlinks
 */
router.get('/export', async (req: Request, res: Response) => {
    try {
        const deals = await prisma.deal.findMany({
            orderBy: { processedAt: 'desc' },
        });

        // Create workbook
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Deals');

        // Define columns
        worksheet.columns = [
            { header: 'Company Name', key: 'companyName', width: 30 },
            { header: 'Website', key: 'website', width: 30 },
            { header: 'Status', key: 'status', width: 15 },
            { header: 'Stage', key: 'stage', width: 15 },
            { header: 'Year Founded', key: 'yearFounded', width: 15 },
            { header: 'Country', key: 'country', width: 20 },
            { header: 'Theme', key: 'theme', width: 25 },
            { header: 'Funding Requested', key: 'fundingRequested', width: 20 },
            { header: 'Summary', key: 'summary', width: 60 },
            { header: 'Source File', key: 'sourceFile', width: 40 },
            { header: 'Processed At', key: 'processedAt', width: 20 },
        ];

        // Add rows with hyperlinks
        deals.forEach((deal, index) => {
            const rowNum = index + 2; // +2 because row 1 is header

            // Parse source documents for file link
            let sourceFileName = '';
            let sourceFilePath = '';
            try {
                const docs = JSON.parse(deal.sourceDocuments || '[]');
                if (docs.length > 0) {
                    sourceFileName = docs[0].name || 'View File';
                    const filename = docs[0].path?.split('/').pop();
                    sourceFilePath = filename ? `http://localhost:3000/uploads/${filename}` : '';
                }
            } catch (e) { }

            const row = worksheet.addRow({
                companyName: deal.companyName,
                website: deal.website || '',
                status: deal.status || 'Review',
                stage: deal.stage || '',
                yearFounded: deal.yearFounded || '',
                country: deal.country || '',
                theme: deal.theme || '',
                fundingRequested: deal.fundingRequested || '',
                summary: deal.summary,
                sourceFile: sourceFileName,
                processedAt: deal.processedAt.toISOString().split('T')[0],
            });

            // Add hyperlink to website cell
            if (deal.website) {
                const websiteUrl = deal.website.startsWith('http') ? deal.website : `https://${deal.website}`;
                row.getCell('website').value = {
                    text: deal.website,
                    hyperlink: websiteUrl,
                };
                row.getCell('website').font = { color: { argb: 'FF0066CC' }, underline: true };
            }

            // Add hyperlink to source file
            if (sourceFilePath) {
                row.getCell('sourceFile').value = {
                    text: sourceFileName,
                    hyperlink: sourceFilePath,
                };
                row.getCell('sourceFile').font = { color: { argb: 'FF0066CC' }, underline: true };
            }
        });

        // Style header row
        worksheet.getRow(1).font = { bold: true };
        worksheet.getRow(1).fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF4F46E5' },
        };
        worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };

        // Set response headers
        res.setHeader(
            'Content-Type',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader(
            'Content-Disposition',
            `attachment; filename=deals-export-${Date.now()}.xlsx`
        );

        // Write to response
        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error('Error exporting deals:', error);
        res.status(500).json({
            error: error instanceof Error ? error.message : 'Failed to export deals',
        });
    }
});

export default router;
