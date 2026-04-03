import { useState, useEffect, useCallback } from 'react';
import { io } from 'socket.io-client';
import './index.css';
import { fetchDeals, deleteDeal, uploadFiles, exportDeals, updateDealStatus, fetchMetrics, type Deal, type Metrics } from './lib/api';
import UploadModal from './components/UploadModal';
import SummaryModal from './components/SummaryModal';
import DealsTable from './components/DealsTable';



function App() {
    const [deals, setDeals] = useState<Deal[]>([]);
    const [pagination, setPagination] = useState({ page: 1, pageSize: 10, total: 0, totalPages: 0 });
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [uploadModal, setUploadModal] = useState(false);
    const [summaryModal, setSummaryModal] = useState<{ open: boolean; deal?: Deal }>({ open: false });
    const [metrics, setMetrics] = useState<Metrics>({ total: 0, active: 0, closed: 0, review: 0 });

    const loadDeals = useCallback(async (page = 1) => {
        setLoading(true);
        try {
            const params: any = { page, pageSize: pagination.pageSize };
            if (search) params.search = search;
            if (statusFilter !== 'all') params.status = statusFilter;

            const data = await fetchDeals(params);
            setDeals(data.deals);
            setPagination(data.pagination);
        } catch (error) {
            console.error('Failed to load deals:', error);
        } finally {
            setLoading(false);
        }
    }, [pagination.pageSize, search, statusFilter]);

    const loadMetrics = useCallback(async () => {
        try {
            const data = await fetchMetrics();
            setMetrics(data);
        } catch (error) {
            console.error('Failed to load metrics:', error);
        }
    }, []);

    // Initial load
    useEffect(() => {
        loadDeals();
        loadMetrics();
    }, []);

    // Debounced search - triggers as user types
    useEffect(() => {
        const timer = setTimeout(() => {
            loadDeals(1);
        }, 300); // 300ms debounce

        return () => clearTimeout(timer);
    }, [search, statusFilter]);

    // Socket.io connection for real-time updates
    useEffect(() => {
        // Socket URL: Uses VITE_SOCKET_URL if set (for tunnel/production), otherwise uses origin for local dev
        const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
        const socket = io(socketUrl);

        socket.on('connect', () => {
            console.log('Connected to WebSocket');
        });

        socket.on('deal:processing_start', (data: any) => {
            console.log('Processing started:', data);
            loadDeals(1); // Reload to show processing state
            loadMetrics();
        });

        socket.on('deal:processing_complete', (data: any) => {
            console.log('Processing complete:', data);
            loadDeals(pagination.page); // Reload current page to show new data
            loadMetrics();
        });

        return () => {
            socket.disconnect();
        };
    }, [pagination.page, loadDeals, loadMetrics]);


    const handleUpload = async (files: FileList) => {
        try {
            // Upload returns placeholder deals immediately
            const newDeals = await uploadFiles(files);

            // Immediately add to table to show "Processing..." state
            if (newDeals && newDeals.length > 0) {
                setDeals(prev => [...newDeals, ...prev]);
                loadMetrics();
            }

            // Start polling to update when processing completes
            setTimeout(() => {
                loadDeals(1);
                loadMetrics();
            }, 3000);
        } catch (error) {
            console.error('Upload error:', error);
            alert(`Upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    };

    const handleDelete = async (id: string) => {
        try {
            await deleteDeal(id);
            loadDeals(pagination.page);
            loadMetrics();
        } catch (error) {
            alert('Delete failed');
        }
    };

    const handleStatusChange = async (id: string, newStatus: string) => {
        // Optimistic update: update local state immediately
        const previousDeals = [...deals];
        setDeals(deals.map(deal =>
            deal.id === id ? { ...deal, status: newStatus } : deal
        ));

        try {
            await updateDealStatus(id, newStatus);
            // Silently refresh metrics in background (no loading state)
            loadMetrics();
        } catch (error) {
            // Revert on error
            setDeals(previousDeals);
            alert('Failed to update status');
        }
    };

    const handleExport = async () => {
        try {
            await exportDeals();
        } catch (error) {
            alert('Export failed');
        }
    };

    // Calculate % change (assuming last week was 0 for all metrics)
    const getChangeText = (value: number) => {
        if (value === 0) return 'No change';
        return `+${value * 100}% from last week`; // Since last week was 0, any value is 100% * count increase
    };

    const metricItems = [
        { label: 'Total Deals', value: metrics.total, change: getChangeText(metrics.total), positive: metrics.total > 0, icon: 'box', color: 'indigo' },
        { label: 'Active Pipeline', value: metrics.active, change: getChangeText(metrics.active), positive: metrics.active > 0, icon: 'zap', color: 'blue' },
        { label: 'Closed Won', value: metrics.closed, change: getChangeText(metrics.closed), positive: metrics.closed > 0, icon: 'check', color: 'emerald' },
        { label: 'Pending Review', value: metrics.review, change: getChangeText(metrics.review), positive: metrics.review > 0, icon: 'clock', color: 'amber' },
    ];

    return (
        <div className="app">
            {/* Sidebar - Simplified */}
            <aside className="sidebar sidebar-compact">
                <div className="sidebar-logo">
                    <div className="logo-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                            <path d="M13 10V3L4 14h7v7l9-11h-7z" />
                        </svg>
                    </div>
                    <span className="logo-text">DealFlow</span>
                </div>

                <nav className="sidebar-nav">
                </nav>

                <div className="sidebar-footer">
                    <div className="user-profile">
                        <div className="user-avatar">AR</div>
                        <div className="user-info">
                            <div className="user-name">Ashok Raj</div>
                            <div className="user-role">Admin</div>
                        </div>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <main className="main-content">
                <header className="header">
                    <div className="header-title">
                        <h1>Deal Flow Dashboard</h1>
                        <p>Welcome back! Here's your deal flow overview.</p>
                    </div>
                    <div className="header-actions">
                        <button className="btn btn-primary" onClick={() => setUploadModal(true)}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M12 4v16m8-8H4" />
                            </svg>
                            New Upload
                        </button>
                    </div>
                </header>

                <div className="content">
                    {/* Metrics */}
                    <div className="metrics-grid">
                        {metricItems.map((m, i) => (
                            <div key={i} className="metric-card">
                                <div className="metric-header">
                                    <div className={`metric-icon ${m.color}`}>
                                        {m.icon === 'box' && (
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                                                <path d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                                            </svg>
                                        )}
                                        {m.icon === 'zap' && (
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                                                <path d="M13 10V3L4 14h7v7l9-11h-7z" />
                                            </svg>
                                        )}
                                        {m.icon === 'check' && (
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                                                <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                            </svg>
                                        )}
                                        {m.icon === 'clock' && (
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                                                <circle cx="12" cy="12" r="9" />
                                                <path d="M12 6v6l4 2" />
                                            </svg>
                                        )}
                                    </div>
                                    <span className={`metric-change ${m.positive ? 'positive' : 'negative'}`}>
                                        {m.change}
                                    </span>
                                </div>
                                <div className="metric-value">{m.value}</div>
                                <div className="metric-label">{m.label}</div>
                            </div>
                        ))}
                    </div>

                    {/* Table */}
                    <div className="table-card">
                        <div className="table-header">
                            <div className="table-title">
                                <h2>Recent Deals</h2>
                                <span className="table-count">{pagination.total} total</span>
                            </div>
                            <div className="table-actions">
                                <button className="btn btn-secondary" onClick={handleExport}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                    </svg>
                                    Export
                                </button>
                                <div className="search-input">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <circle cx="11" cy="11" r="8" />
                                        <path d="M21 21l-4.35-4.35" />
                                    </svg>
                                    <input
                                        type="text"
                                        placeholder="Search deals..."
                                        value={search}
                                        onChange={e => setSearch(e.target.value)}
                                    />
                                </div>
                                <select
                                    className="status-filter-select"
                                    value={statusFilter}
                                    onChange={e => setStatusFilter(e.target.value)}
                                >
                                    <option value="all">All Status</option>
                                    <option value="Active">Active</option>
                                    <option value="Review">Review</option>
                                    <option value="Closed">Closed</option>
                                </select>
                            </div>
                        </div>

                        <DealsTable
                            deals={deals}
                            loading={loading}
                            onDelete={handleDelete}
                            onStatusChange={handleStatusChange}
                            onViewSummary={(deal) => setSummaryModal({ open: true, deal })}
                        />

                        {!loading && deals.length > 0 && pagination.totalPages > 1 && (
                            <div className="pagination">
                                <span className="pagination-info">
                                    Page {pagination.page} of {pagination.totalPages}
                                </span>
                                <div className="pagination-buttons">
                                    <button
                                        className="pagination-btn"
                                        disabled={pagination.page === 1}
                                        onClick={() => loadDeals(pagination.page - 1)}
                                    >
                                        ← Previous
                                    </button>
                                    <button
                                        className="pagination-btn"
                                        disabled={pagination.page >= pagination.totalPages}
                                        onClick={() => loadDeals(pagination.page + 1)}
                                    >
                                        Next →
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                </div>
            </main>

            {/* Modals */}
            <UploadModal
                isOpen={uploadModal}
                onClose={() => setUploadModal(false)}
                onUpload={handleUpload}
            />
            <SummaryModal
                isOpen={summaryModal.open}
                onClose={() => setSummaryModal({ open: false })}
                companyName={summaryModal.deal?.companyName || ''}
                summary={summaryModal.deal?.summary || ''}
            />
        </div>
    );
}

export default App;
