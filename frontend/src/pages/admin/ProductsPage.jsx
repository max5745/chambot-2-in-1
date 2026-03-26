import React, { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Search, X, RotateCcw, Star, LayoutGrid, Table, Filter, ScanLine, CheckCircle, XCircle, Save, Edit3, AlertTriangle, ChevronRight, Cpu } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getProducts, getCategories, updateProduct, deleteProduct, getImageUrl, getProductById, setMainVariant, updateVariantThreshold, checkProductEmbedding, embedSingleProduct, reindexEmbeddings, getEmbeddingStatus } from '../../api';
import API from '../../api';
import ProductImage from '../../components/ProductImage';
import toast from 'react-hot-toast';
import './ProductsPage.css';

const formatPrice = (p) =>
    new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', maximumFractionDigits: 0 }).format(p || 0);

const emptyVariant = () => ({ sku: '', price: '', stock_quantity: 0, unit: 'ชิ้น', image_url: '', low_stock_threshold: 5, is_main: false });
const emptyProduct = () => ({ name: '', description: '', category_id: '', is_active: true, variants: [emptyVariant()] });

/* ─── Threshold Adjuster ─── */
const ThresholdAdjuster = ({ variantId, initialValue, onSaved }) => {
    const [value, setValue] = useState(initialValue ?? 5);
    const [saving, setSaving] = useState(false);

    const handleSave = async () => {
        setSaving(true);
        try {
            await updateVariantThreshold(variantId, value);
            toast.success('บันทึกเกณฑ์สต็อกสำเร็จ');
            if (onSaved) onSaved(variantId, value);
        } catch {
            toast.error('บันทึกล้มเหลว');
        } finally { setSaving(false); }
    };

    return (
        <div className="threshold-section">
            <span className="threshold-label">เกณฑ์สต็อกต่ำ:</span>
            <div className="threshold-row">
                <button type="button" className="threshold-btn" onClick={() => setValue(v => Math.max(0, v - 1))}>−</button>
                <input type="number" className="threshold-input" value={value} min={0}
                    onChange={e => setValue(Math.max(0, parseInt(e.target.value) || 0))} />
                <button type="button" className="threshold-btn" onClick={() => setValue(v => v + 1)}>+</button>
            </div>
            <button type="button" className="btn-save-threshold" onClick={handleSave} disabled={saving}>
                {saving ? '...' : 'บันทึก'}
            </button>
        </div>
    );
};

/* ─── Main Component ─── */
const ProductsPage = () => {
    const navigate = useNavigate();
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [search, setSearch] = useState('');
    const [filterCategory, setFilterCategory] = useState('');
    const [filterStatus, setFilterStatus] = useState('active'); // 'active' | 'inactive'
    const [viewMode, setViewMode] = useState('grid');
    const [loading, setLoading] = useState(true);
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [embeddingInfo, setEmbeddingInfo] = useState(null);   // null | { has_embedding, updated_at, text_used }
    const [embeddingLoading, setEmbeddingLoading] = useState(false);
    const [batchEmbedStatus, setBatchEmbedStatus] = useState(null); // { total_products, embedded_products }
    const [batchEmbedRunning, setBatchEmbedRunning] = useState(false);



    const fetchAll = async () => {
        setLoading(true);
        try {
            const [pr, cr] = await Promise.all([getProducts(), getCategories()]);
            setProducts(pr.data.data || []);
            setCategories(cr.data.data || []);
        } catch { }
        finally { setLoading(false); }
    };

    useEffect(() => { fetchAll(); }, []);

    // Fetch embedding coverage on mount
    useEffect(() => {
        getEmbeddingStatus().then(r => setBatchEmbedStatus(r.data.data)).catch(() => {});
    }, []);

    const handleBatchEmbed = async () => {
        setBatchEmbedRunning(true);
        try {
            await reindexEmbeddings();
            toast.success('กำลังสร้าง embedding สินค้าทั้งหมด...');
            // Poll until all done
            const poll = setInterval(async () => {
                try {
                    const r = await getEmbeddingStatus();
                    setBatchEmbedStatus(r.data.data);
                    if (r.data.data.pending <= 0) {
                        clearInterval(poll);
                        setBatchEmbedRunning(false);
                        toast.success('สร้าง embedding ครบทุกสินค้าแล้ว! 🤖');
                    }
                } catch { clearInterval(poll); setBatchEmbedRunning(false); }
            }, 3000);
        } catch {
            toast.error('เกิดข้อผิดพลาด');
            setBatchEmbedRunning(false);
        }
    };

    const handleSelectProduct = async (p) => {
        setDetailLoading(true);
        setSelectedProduct(p);
        setEmbeddingInfo(null);
        try {
            const [res, embRes] = await Promise.all([
                getProductById(p.product_id),
                checkProductEmbedding(p.product_id),
            ]);
            setSelectedProduct(res.data.data);
            setEmbeddingInfo(embRes.data.data);
        } catch {
            toast.error('ไม่สามารถโหลดข้อมูลสินค้าได้');
            setSelectedProduct(null);
        } finally { setDetailLoading(false); }
    };

    const handleReEmbed = async (productId) => {
        setEmbeddingLoading(true);
        try {
            await embedSingleProduct(productId);
            toast.success('ส่งคำขอ embed แล้ว — รอสักครู่');
            // Re-check after 3s
            setTimeout(async () => {
                try {
                    const r = await checkProductEmbedding(productId);
                    setEmbeddingInfo(r.data.data);
                } catch { } finally { setEmbeddingLoading(false); }
            }, 3000);
        } catch { toast.error('เกิดข้อผิดพลาด'); setEmbeddingLoading(false); }
    };

    const handleSetMain = async (variantId) => {
        try {
            await setMainVariant(variantId);
            toast.success('ตั้งเป็นตัวเลือกหลักสำเร็จ');
            const res = await getProductById(selectedProduct.product_id);
            setSelectedProduct(res.data.data);
            getProducts().then(r => setProducts(r.data.data || []));
        } catch { toast.error('เกิดข้อผิดพลาด'); }
    };

    const handleThresholdSaved = (variantId, newValue) => {
        setSelectedProduct(prev => ({
            ...prev,
            variants: prev.variants.map(v =>
                v.variant_id === variantId ? { ...v, low_stock_threshold: newValue } : v
            )
        }));
    };

    const handleToggleActive = async (p) => {
        try {
            const newStatus = !p.is_active;
            await updateProduct(p.product_id, { name: p.product_name || p.name, is_active: newStatus });
            toast.success(newStatus ? 'เปิดการใช้งานสินค้าสำเร็จ' : 'ปิดการใช้งานสินค้าสำเร็จ');
            
            // Refresh detail
            const res = await getProductById(p.product_id);
            setSelectedProduct(res.data.data);
            fetchAll();
        } catch {
            toast.error('เกิดข้อผิดพลาด');
        }
    };

    const openAdd = () => {
        navigate('/admin/products/add');
    };
    const openEdit = (p) => {
        navigate(`/admin/products/edit/${p.product_id}`);
    };

    const handleDelete = async (p) => {
        const isActive = p.is_active;
        const msg = isActive
            ? `ต้องการปิดการใช้งานสินค้า "${p.product_name || p.name}"?`
            : `ต้องการลบสินค้า "${p.product_name || p.name}" ออกอย่างถาวร?\n(ข้อมูลจะถูกลบออกจากระบบทันทีและไม่สามารถกู้คืนได้)`;

        if (!window.confirm(msg)) return;
        try {
            await deleteProduct(p.product_id);
            toast.success(isActive ? 'ปิดการใช้งานสินค้าสำเร็จ' : 'ลบสินค้าถาวรสำเร็จ');
            fetchAll();
        } catch { toast.error('เกิดข้อผิดพลาด'); }
    };

    const filtered = products.filter(p => {
        const matchSearch = (p.product_name || '').toLowerCase().includes(search.toLowerCase());
        const matchCategory = !filterCategory || String(p.category_id) === String(filterCategory);
        const matchStatus = filterStatus === 'all' || (filterStatus === 'active' ? p.is_active : !p.is_active);
        return matchSearch && matchCategory && matchStatus;
    });

    const openOcr = () => navigate('/admin/ocr');

    return (
        <div>
            {/* ── Header ── */}
            <div className="admin-page-header">
                <div>
                    <h1 className="admin-page-title">สินค้าทั้งหมด</h1>
                    <p className="admin-page-subtitle">{filtered.length} / {products.length} รายการ</p>
                </div>
                <div className="products-actions">
                    <div className="admin-search-wrap" style={{ gap: 6, padding: '6px 12px' }}>
                        <Filter size={14} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
                        <select className="admin-search-input" value={filterCategory}
                            onChange={e => setFilterCategory(e.target.value)} style={{ width: 140, cursor: 'pointer' }}>
                            <option value="">ทุกหมวดหมู่</option>
                            {categories.map(c => <option key={c.category_id} value={c.category_id}>{c.name}</option>)}
                        </select>
                    </div>
                    <div className="admin-search-wrap">
                        <Search size={16} />
                        <input value={search} onChange={e => setSearch(e.target.value)}
                            placeholder="ค้นหาสินค้า..." className="admin-search-input" />
                    </div>
                    <div className="view-toggle">
                        <button className={`view-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`}
                            onClick={() => setViewMode('grid')} title="Grid"><LayoutGrid size={16} /></button>
                        <button className={`view-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
                            onClick={() => setViewMode('table')} title="Table"><Table size={16} /></button>
                    </div>
                    <button className="btn btn-secondary btn-sm" onClick={fetchAll} title="รีเฟรช"><RotateCcw size={15} /></button>
                    {/* Batch embed button */}
                    <button
                        className="btn btn-secondary"
                        onClick={handleBatchEmbed}
                        disabled={batchEmbedRunning}
                        title="สร้าง AI Embedding สำหรับสินค้าทั้งหมด"
                        style={{ gap: 6, position: 'relative' }}
                    >
                        {batchEmbedRunning
                            ? <><div className="spinner" style={{ width: 14, height: 14 }} /> กำลังสร้าง...  </>
                            : <><Cpu size={15} /> Embed ทั้งหมด   </>
                        }
                        {batchEmbedStatus && (
                            <span style={{
                                fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 99,
                                background: batchEmbedStatus.pending > 0 ? 'rgba(239,68,68,0.15)' : 'rgba(52,211,153,0.15)',
                                color: batchEmbedStatus.pending > 0 ? '#f87171' : '#34d399',
                            }}>
                                {batchEmbedStatus.embedded_products}/{batchEmbedStatus.total_products}
                            </span>
                        )}
                    </button>
                    <button
                        className="btn btn-secondary"
                        onClick={openOcr}
                        title="นำเข้าสินค้าด้วยรูปภาพ + AI"
                    >
                        <ScanLine size={16} /> เพิ่มด้วยรูปภาพ
                    </button>
                    <button className="btn btn-primary" onClick={openAdd}><Plus size={18} /> เพิ่มสินค้า</button>
                </div>
            </div>

            {/* ── Status Tabs ── */}
            <div style={{ display: 'flex', gap: 4, marginBottom: 16 }}>
                {[
                    { key: 'active', label: '✅ เปิดใช้งาน', count: products.filter(p => p.is_active).length },
                    { key: 'inactive', label: '⏸️ ปิดใช้งาน', count: products.filter(p => !p.is_active).length },
                ].map(tab => (
                    <button
                        key={tab.key}
                        onClick={() => setFilterStatus(tab.key)}
                        style={{
                            padding: '7px 16px', borderRadius: 10, border: 'none', cursor: 'pointer',
                            fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 7,
                            transition: 'all .15s',
                            background: filterStatus === tab.key ? 'rgba(170,93,198,0.12)' : 'var(--bg-secondary)',
                            color: filterStatus === tab.key ? '#000000' : 'var(--text-secondary)',
                            boxShadow: filterStatus === tab.key ? '0 0 0 1px rgba(170,93,198,0.3)' : '0 0 0 1px var(--border)',
                        }}
                    >
                        {tab.label}
                        <span style={{
                            background: filterStatus === tab.key ? 'rgba(170,93,198,0.15)' : 'var(--bg-surface)',
                            color: filterStatus === tab.key ? '#000000' : 'var(--text-secondary)',
                            borderRadius: 99, padding: '1px 8px', fontSize: 11, fontWeight: 700,
                        }}>{tab.count}</span>
                    </button>
                ))}
            </div>

            {/* ── Content ── */}
            {loading ? (
                <div className="products-grid">
                    {[...Array(8)].map((_, i) => <div key={i} className="skeleton" style={{ height: 300, borderRadius: 18 }} />)}
                </div>
            ) : viewMode === 'grid' ? (
                <>
                    <div className="products-grid">
                        {filtered.map(p => (
                            <div key={p.product_id} className="product-card" onClick={() => handleSelectProduct(p)}>
                                {/* Hover action buttons */}
                                <div className="product-card-actions" onClick={e => e.stopPropagation()}>
                                    <button className="product-card-action-btn edit" title="แก้ไข" onClick={() => openEdit(p)}>
                                        <Pencil size={13} />
                                    </button>
                                    <button className="product-card-action-btn del" title={p.is_active ? "ปิดการใช้งาน" : "ลบถาวร"} onClick={() => handleDelete(p)}>
                                        <Trash2 size={13} />
                                    </button>
                                </div>
                                <div className="product-card-image">
                                    <ProductImage src={p.image_url} alt={p.product_name} />
                                    {p.total_stock <= (p.low_stock_threshold || 5) && (
                                        <div className="stock-badge warning">⚠ สต็อกต่ำ</div>
                                    )}
                                </div>
                                <div className="product-card-content">
                                    {p.category_name && <div className="product-card-cat">{p.category_name}</div>}
                                    <h3 className="product-card-title">{p.product_name}</h3>
                                    <p className="product-card-price">
                                        {p.min_price ? formatPrice(p.min_price) : '—'}
                                        {p.max_price && p.max_price !== p.min_price ? ` – ${formatPrice(p.max_price)}` : ''}
                                    </p>
                                    <div className="product-card-stock">สต็อก: {p.total_stock ?? 0}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                    {filtered.length === 0 && (
                        <div className="empty-state"><Search size={52} /><p>ไม่พบสินค้าที่คุณค้นหา</p></div>
                    )}
                </>
            ) : (
                /* ── Table View ── */
                <div className="card" style={{ overflow: 'hidden' }}>
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>รูป</th><th>ชื่อสินค้า</th><th>หมวดหมู่</th>
                                <th>ราคา</th><th>สต็อกรวม</th><th>สถานะ</th><th>จัดการ</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map(p => (
                                <tr key={p.product_id} style={{ cursor: 'pointer' }} onClick={() => handleSelectProduct(p)}>
                                    <td><div className="product-thumb"><ProductImage src={p.image_url} alt={p.product_name} /></div></td>
                                    <td>
                                        <div style={{ fontWeight: 700, fontSize: 14 }}>{p.product_name}</div>
                                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{p.variant_count || 0} variant</div>
                                    </td>
                                    <td>{p.category_name ? <span className="badge badge-purple">{p.category_name}</span> : <span style={{ color: 'var(--text-secondary)' }}>—</span>}</td>
                                    <td><span style={{ fontWeight: 700, color: '#AA5DC6' }}>{p.min_price ? formatPrice(p.min_price) : '—'}</span></td>
                                    <td>
                                        {p.total_stock <= (p.low_stock_threshold || 5)
                                            ? <span className="badge badge-orange">⚠ {p.total_stock ?? 0}</span>
                                            : <span className="badge badge-green">{p.total_stock ?? 0}</span>}
                                    </td>
                                    <td><span className={`badge ${p.is_active ? 'badge-green' : 'badge-gray'}`}>{p.is_active ? 'เปิด' : 'ปิด'}</span></td>
                                    <td>
                                        <div style={{ display: 'flex', gap: 8 }} onClick={e => e.stopPropagation()}>
                                            <button className="btn btn-secondary btn-sm" onClick={() => openEdit(p)}><Pencil size={13} /></button>
                                            <button className="btn btn-outline btn-sm" style={{ color: '#f87171', borderColor: 'rgba(248,113,113,0.3)' }}
                                                onClick={() => handleDelete(p)} title={p.is_active ? "ปิดการใช้งาน" : "ลบถาวร"}><Trash2 size={13} /></button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {filtered.length === 0 && (
                                <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 48 }}>ไม่พบสินค้า</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}

            {/* ─── Detail Modal (center popup, large readable) ─── */}
            {selectedProduct && (
                <div className="modal-overlay" onClick={() => setSelectedProduct(null)}>
                    <div className="modal-box prod-detail-modal" onClick={e => e.stopPropagation()}>
                        {/* Header */}
                        <div className="modal-header" style={{ padding: '22px 28px 18px' }}>
                            <div>
                                <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#000000' }}>
                                    {selectedProduct.product_name || selectedProduct.name}
                                </h2>
                                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                                    <span className="badge badge-purple" style={{ fontSize: 13, padding: '5px 14px' }}>
                                        {selectedProduct.category_name || 'ไม่ระบุหมวดหมู่'}
                                    </span>
                                    <span className={`badge ${selectedProduct.is_active ? 'badge-green' : 'badge-gray'}`}
                                        style={{ fontSize: 13, padding: '5px 14px' }}>
                                        {selectedProduct.is_active ? '✅ เปิดใช้งาน' : '⏸️ ปิดใช้งาน'}
                                    </span>
                                </div>
                            </div>
                            <button className="modal-close" onClick={() => setSelectedProduct(null)}>
                                <X size={24} />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="modal-body" style={{ padding: '0 28px 8px' }}>
                            {detailLoading ? (
                                <div className="spinner-wrap"><div className="spinner" /></div>
                            ) : (
                                <div className="prod-detail-grid">
                                    {/* Left: Image + numbers */}
                                    <div className="prod-detail-img-col">
                                        <div className="prod-detail-img">
                                            {(() => {
                                                const mainVariant = selectedProduct.variants?.find(v => v.is_main);
                                                const displayUrl = mainVariant?.image_url || selectedProduct.image_url;
                                                return <ProductImage src={displayUrl} alt={selectedProduct.product_name} />;
                                            })()}
                                        </div>
                                        <div className="prod-detail-numbers">
                                            <div className="prod-num-box">
                                                <div className="prod-num-label">💰 ราคาขาย</div>
                                                <div className="prod-num-val" style={{ color: '#AA5DC6' }}>
                                                    {(() => {
                                                        const prices = selectedProduct.variants?.map(v => Number(v.price)).filter(p => p > 0) || [];
                                                        if (prices.length === 0) return formatPrice(selectedProduct.min_price || 0);
                                                        const minP = Math.min(...prices);
                                                        const maxP = Math.max(...prices);
                                                        return minP === maxP
                                                            ? formatPrice(minP)
                                                            : <>{formatPrice(minP)}<span style={{ fontSize: 16 }}> – {formatPrice(maxP)}</span></>;
                                                    })()}
                                                </div>
                                            </div>
                                            <div className="prod-num-box">
                                                <div className="prod-num-label">📦 สต็อกรวมทั้งหมด</div>
                                                <div className="prod-num-val">
                                                    {(() => {
                                                        const totalStock = selectedProduct.variants?.reduce((sum, v) => sum + (Number(v.stock_quantity) || 0), 0)
                                                            ?? selectedProduct.total_stock ?? 0;
                                                        // Find most common unit among variants
                                                        const units = selectedProduct.variants?.map(v => v.unit).filter(Boolean) || [];
                                                        const unit = units.length > 0 ? units[0] : 'ชิ้น';
                                                        return <>{totalStock}<span style={{ fontSize: 16, color: 'var(--text-secondary)', marginLeft: 6 }}>{unit}</span></>;
                                                    })()}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Right: Description + Variants */}
                                    <div className="prod-detail-info-col">
                                        {selectedProduct.description && (
                                            <div className="prod-detail-section">
                                                <div className="prod-detail-section-title">📝 รายละเอียดสินค้า</div>
                                                <p style={{ fontSize: 15, color: '#2d3748', lineHeight: 1.8, margin: 0 }}>
                                                    {selectedProduct.description}
                                                </p>
                                            </div>
                                        )}

                                        <div className="prod-detail-section">
                                            <div className="prod-detail-section-title">
                                                🏷️ ตัวเลือกสินค้า ({selectedProduct.variants?.length || 0} รายการ)
                                            </div>
                                            <div className="variant-list">
                                                {selectedProduct.variants?.map(v => (
                                                    <div key={v.variant_id}
                                                        className={`variant-item ${v.is_main ? 'main' : ''}`}
                                                        style={{ padding: '14px 16px', gap: 14 }}>
                                                        <div className="v-img" style={{ width: 52, height: 52, borderRadius: 10 }}>
                                                            <ProductImage src={v.image_url} size={14} />
                                                        </div>
                                                        <div className="v-info">
                                                            <div style={{ fontSize: 15, fontWeight: 700, color: '#000000', marginBottom: 4 }}>
                                                                {v.sku || 'ไม่มีรหัสสินค้า'}
                                                            </div>
                                                            <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 8 }}>
                                                                {v.unit && <span>{v.unit} · </span>}
                                                                {formatPrice(v.price)} · สต็อก: <strong style={{ color: '#000000' }}>{v.stock_quantity}</strong>
                                                            </div>
                                                            <ThresholdAdjuster
                                                                variantId={v.variant_id}
                                                                initialValue={v.low_stock_threshold}
                                                                onSaved={handleThresholdSaved}
                                                            />
                                                        </div>
                                                        <div className="v-actions">
                                                            {v.is_main ? (
                                                                <span title="ตัวเลือกหลัก">
                                                                    <Star size={22} fill="#AA5DC6" color="#AA5DC6" />
                                                                </span>
                                                            ) : (
                                                                <button title="ตั้งเป็นตัวหลัก"
                                                                    onClick={() => handleSetMain(v.variant_id)}
                                                                    className="btn-set-main">
                                                                    <Star size={22} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* ── Embedding Status Section ── */}
                        <div style={{ padding: '0 28px 16px' }}>
                            <div style={{
                                borderRadius: 12,
                                border: `1px solid ${embeddingInfo?.has_embedding ? 'rgba(52,211,153,0.25)' : 'rgba(239,68,68,0.25)'}`,
                                background: embeddingInfo?.has_embedding ? 'rgba(52,211,153,0.05)' : 'rgba(239,68,68,0.04)',
                                padding: '14px 18px',
                                display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12,
                            }}>
                                <div style={{ display: 'flex', gap: 10, flex: 1, minWidth: 0 }}>
                                    <Cpu size={16} style={{ marginTop: 2, flexShrink: 0, color: embeddingInfo?.has_embedding ? '#34d399' : '#f87171' }} />
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                            <span style={{ fontSize: 13, fontWeight: 700, color: '#000000' }}>AI Embedding</span>
                                            {embeddingInfo === null ? (
                                                <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>กำลังตรวจสอบ...</span>
                                            ) : embeddingInfo.has_embedding ? (
                                                <span style={{ fontSize: 11, fontWeight: 700, color: '#34d399', background: 'rgba(52,211,153,0.12)', padding: '2px 8px', borderRadius: 99 }}>✓ มี Embedding</span>
                                            ) : (
                                                <span style={{ fontSize: 11, fontWeight: 700, color: '#f87171', background: 'rgba(239,68,68,0.12)', padding: '2px 8px', borderRadius: 99 }}>✗ ไม่มี Embedding</span>
                                            )}
                                        </div>
                                        {embeddingInfo?.has_embedding && (
                                            <>
                                                <p style={{ margin: '0 0 4px', fontSize: 12, color: 'var(--text-secondary)' }}>
                                                    อัปเดตล่าสุด: {new Date(embeddingInfo.updated_at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}
                                                </p>
                                                {embeddingInfo.text_used && (
                                                    <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 400 }}
                                                        title={embeddingInfo.text_used}>
                                                        📝 {embeddingInfo.text_used.slice(0, 120)}{embeddingInfo.text_used.length > 120 ? '…' : ''}
                                                    </p>
                                                )}
                                            </>
                                        )}
                                        {embeddingInfo && !embeddingInfo.has_embedding && (
                                            <p style={{ margin: 0, fontSize: 12, color: 'rgba(239,68,68,0.6)' }}>
                                                สินค้านี้ยังไม่มีข้อมูล embedding — AI จะค้นหาสินค้านี้ไม่พบ
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <button
                                    className="btn btn-secondary btn-sm"
                                    style={{ flexShrink: 0, fontSize: 12, gap: 6 }}
                                    disabled={embeddingLoading}
                                    onClick={() => handleReEmbed(selectedProduct.product_id)}
                                    title="Re-embed สินค้านี้ใหม่"
                                >
                                    {embeddingLoading
                                        ? <><div className="spinner" style={{ width: 12, height: 12 }} /> กำลัง...</>
                                        : <><RotateCcw size={13} /> Re-embed</>
                                    }
                                </button>
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="modal-footer" style={{ padding: '16px 28px 24px', gap: 12 }}>
                            <button className="btn btn-secondary"
                                style={{ minHeight: 52, fontSize: 16, color: '#f87171', gap: 8 }}
                                onClick={() => { const p = selectedProduct; setSelectedProduct(null); handleDelete(p); }}>
                                <Trash2 size={18} /> {selectedProduct.is_active ? 'ปิดการใช้งานสินค้า' : 'ลบสินค้าถาวร'}
                            </button>
                            <button className="btn btn-primary"
                                style={{
                                    minHeight: 52, fontSize: 16, gap: 8, flex: 1,
                                    ...(selectedProduct.is_active ? {} : { background: '#10b981', borderColor: '#10b981' })
                                }}
                                onClick={() => {
                                    if (selectedProduct.is_active) {
                                        const p = selectedProduct;
                                        setSelectedProduct(null);
                                        openEdit(p);
                                    } else {
                                        handleToggleActive(selectedProduct);
                                    }
                                }}>
                                {selectedProduct.is_active ? (
                                    <><Pencil size={18} /> แก้ไขข้อมูล</>
                                ) : (
                                    <><CheckCircle size={18} /> เปิดการใช้งานสินค้า</>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
};

export default ProductsPage;
