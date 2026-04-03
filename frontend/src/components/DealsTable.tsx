import { useState, useMemo, type CSSProperties } from 'react';
import {
    useReactTable,
    getCoreRowModel,
    flexRender,
    createColumnHelper,
    type Header,
} from '@tanstack/react-table';
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    type DragEndEvent,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    horizontalListSortingStrategy,
    useSortable,
    sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Deal } from '../lib/api';

// --- Utility Functions (Moved from App.tsx) ---
const avatarColors = [
    'linear-gradient(135deg, #f87171, #ef4444)',
    'linear-gradient(135deg, #fb923c, #f97316)',
    'linear-gradient(135deg, #fbbf24, #f59e0b)',
    'linear-gradient(135deg, #34d399, #10b981)',
    'linear-gradient(135deg, #22d3ee, #06b6d4)',
    'linear-gradient(135deg, #60a5fa, #3b82f6)',
    'linear-gradient(135deg, #818cf8, #6366f1)',
    'linear-gradient(135deg, #a78bfa, #8b5cf6)',
    'linear-gradient(135deg, #f472b6, #ec4899)',
];

function getAvatarColor(name: string) {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return avatarColors[Math.abs(hash) % avatarColors.length];
}

function getStageBadgeClass(stage: string | null) {
    if (!stage) return 'slate';
    const s = stage.toLowerCase();
    if (s.includes('seed')) return 'emerald';
    if (s.includes('series')) return 'indigo';
    return 'amber';
}

function getStatusBadgeClass(status: string | null) {
    if (!status) return 'slate';
    const s = status.toLowerCase();
    if (s === 'active') return 'emerald';
    if (s === 'closed') return 'indigo';
    return 'amber';
}

// --- Draggable Header Component ---
const DraggableHeader = ({ header }: { header: Header<Deal, unknown> }) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: header.column.id,
    });

    const style: CSSProperties = {
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.8 : 1,
        position: 'relative',
        zIndex: isDragging ? 1 : 0,
        cursor: isDragging ? 'grabbing' : 'grab',
        width: header.getSize(),
    };

    return (
        <th
            ref={setNodeRef}
            style={style}
            className="draggable-header"
            colSpan={header.colSpan}
        >
            <div className="header-content" {...attributes} {...listeners}>
                {header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext())}
            </div>

            {/* Resizer */}
            <div
                onMouseDown={header.getResizeHandler()}
                onTouchStart={header.getResizeHandler()}
                className={`resizer ${header.column.getIsResizing() ? 'isResizing' : ''}`}
            />
        </th>
    );
};

// --- Main Component ---
interface DealsTableProps {
    deals: Deal[];
    loading: boolean;
    onDelete: (id: string) => void;
    onStatusChange: (id: string, status: string) => void;
    onViewSummary: (deal: Deal) => void;
}

export default function DealsTable({ deals, loading, onDelete, onStatusChange, onViewSummary }: DealsTableProps) {
    const columnHelper = createColumnHelper<Deal>();

    const columns = useMemo(
        () => [
            columnHelper.accessor('companyName', {
                id: 'companyName',
                header: 'Company',
                cell: info => {
                    const deal = info.row.original;
                    const isProcessing = deal.isProcessing;
                    return (
                        <div className="company-cell">
                            <div
                                className="company-avatar"
                                style={{ background: getAvatarColor(deal.companyName) }}
                            >
                                {deal.companyName.substring(0, 2).toUpperCase()}
                            </div>
                            <div className="company-info">
                                <h4>{isProcessing ? <span className="processing-text">{deal.companyName}</span> : deal.companyName}</h4>
                            </div>
                        </div>
                    );
                },
                size: 250,
                minSize: 200,
            }),
            columnHelper.accessor('website', {
                id: 'website',
                header: 'Website',
                cell: info => {
                    const website = info.getValue();
                    if (!website) return <span className="text-muted">—</span>;
                    return (
                        <a
                            href={website.startsWith('http') ? website : `https://${website}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="website-link"
                        >
                            {website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="12" height="12" style={{ marginLeft: '4px' }}>
                                <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" />
                            </svg>
                        </a>
                    );
                },
                size: 200,
            }),
            columnHelper.accessor('status', {
                id: 'status',
                header: 'Status',
                cell: info => {
                    const deal = info.row.original;
                    return (
                        <select
                            className={`status-select ${getStatusBadgeClass(deal.status)}`}
                            value={deal.status || 'Review'}
                            onChange={(e) => onStatusChange(deal.id, e.target.value)}
                            disabled={deal.isProcessing}
                        >
                            <option value="Active">Active</option>
                            <option value="Closed">Closed</option>
                            <option value="Review">Review</option>
                        </select>
                    );
                },
                size: 120,
            }),
            columnHelper.accessor('stage', {
                id: 'stage',
                header: 'Stage',
                cell: info => (
                    <span className={`badge ${getStageBadgeClass(info.getValue())}`}>
                        {info.getValue() || 'Unknown'}
                    </span>
                ),
                size: 120,
            }),
            columnHelper.accessor('yearFounded', {
                id: 'yearFounded',
                header: 'Founded',
                cell: info => info.getValue() || '—',
                size: 100,
            }),
            columnHelper.accessor('country', {
                id: 'country',
                header: 'Location',
                cell: info => info.getValue() || '—',
                size: 150,
            }),
            columnHelper.accessor('theme', {
                id: 'theme',
                header: 'Industry',
                cell: info => (
                    <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={info.getValue() || ''}>
                        {info.getValue() || '—'}
                    </span>
                ),
                size: 150,
            }),
            columnHelper.accessor('fundingRequested', {
                id: 'fundingRequested',
                header: 'Funding',
                cell: info => <span style={{ fontWeight: 500 }}>{info.getValue() || '—'}</span>,
                size: 150,
            }),
            columnHelper.accessor('processedAt', {
                id: 'processedAt',
                header: 'Processed',
                cell: info => {
                    const date = info.getValue();
                    if (!date) return <span className="text-muted">—</span>;
                    const d = new Date(date);
                    return (
                        <span style={{ whiteSpace: 'nowrap', fontSize: '13px' }}>
                            {d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                            <br />
                            <span style={{ color: 'var(--color-text-muted)', fontSize: '12px' }}>
                                {d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                        </span>
                    );
                },
                size: 130,
            }),
            columnHelper.display({
                id: 'actions',
                header: 'Actions',
                cell: info => {
                    const deal = info.row.original;
                    let pdfUrl = '';
                    try {
                        const docs = JSON.parse(deal.sourceDocuments || '[]');
                        if (docs.length > 0 && docs[0].path) {
                            const filename = docs[0].path.split('/').pop();
                            // Use env var for tunnel/production, relative path for local dev
                            const uploadsBase = import.meta.env.VITE_UPLOADS_URL || '/uploads';
                            pdfUrl = `${uploadsBase}/${filename}`;
                        }
                    } catch (e) { }

                    return (
                        <div className="action-buttons">
                            {pdfUrl && (
                                <a
                                    href={pdfUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="action-btn"
                                    title="View Original PDF"
                                >
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                        <path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                    </svg>
                                </a>
                            )}
                            <button
                                className="action-btn"
                                title="View Summary"
                                onClick={() => onViewSummary(deal)}
                                disabled={deal.isProcessing}
                            >
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M4 6h16M4 12h16M4 18h7" />
                                </svg>
                            </button>
                            <button
                                className="action-btn danger"
                                title="Delete"
                                onClick={() => onDelete(deal.id)}
                            >
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                            </button>
                        </div>
                    );
                },
                size: 120,
            }),
        ],
        [onDelete, onStatusChange, onViewSummary]
    );

    // Get default column order from columns definition
    const defaultColumnOrder = useMemo(() => columns.map(c => c.id as string), [columns]);

    const [columnOrder, setColumnOrder] = useState<string[]>(defaultColumnOrder);

    const table = useReactTable({
        data: deals,
        columns,
        state: {
            columnOrder,
        },
        onColumnOrderChange: setColumnOrder,
        getCoreRowModel: getCoreRowModel(),
        columnResizeMode: 'onChange',
    });

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 8, // Require 8px movement before drag starts
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        if (active && over && active.id !== over.id) {
            setColumnOrder(order => {
                const oldIndex = order.indexOf(active.id as string);
                const newIndex = order.indexOf(over.id as string);
                return arrayMove(order, oldIndex, newIndex);
            });
        }
    }

    if (loading) {
        return (
            <div className="loading">
                <div className="spinner"></div>
                <p>Loading deals...</p>
            </div>
        );
    }

    if (deals.length === 0) {
        return (
            <div className="empty-state">
                <div className="empty-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                    </svg>
                </div>
                <h3>No deals found</h3>
                <p>Upload some documents to get started!</p>
            </div>
        );
    }

    return (
        <DndContext
            collisionDetection={closestCenter}
            modifiers={[]}
            onDragEnd={handleDragEnd}
            sensors={sensors}
        >
            <div className="table-container" style={{ overflowX: 'auto', maxWidth: '100%' }}>
                <table className="data-table" style={{ width: table.getTotalSize(), minWidth: '100%' }}>
                    <thead>
                        {table.getHeaderGroups().map(headerGroup => (
                            <tr key={headerGroup.id}>
                                <SortableContext
                                    items={columnOrder}
                                    strategy={horizontalListSortingStrategy}
                                >
                                    {headerGroup.headers.map(header => (
                                        <DraggableHeader key={header.id} header={header} />
                                    ))}
                                </SortableContext>
                            </tr>
                        ))}
                    </thead>
                    <tbody>
                        {table.getRowModel().rows.map(row => (
                            <tr key={row.id} className={row.original.isProcessing ? 'processing-row' : ''}>
                                {row.getVisibleCells().map(cell => (
                                    <td key={cell.id} style={{ width: cell.column.getSize() }}>
                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </DndContext>
    );
}
