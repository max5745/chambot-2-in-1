import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Save, X, Plus, Trash2, Upload, ChevronLeft, Star } from 'lucide-react';
import { 
    createProduct, 
    updateProduct, 
    getProductById, 
    getCategories, 
    uploadImage, 
    getImageUrl 
} from '../../api';
import toast from 'react-hot-toast';
import './ProductsPage.css'; // Reusing existing styles for consistency

const emptyVariant = () => ({ 
    sku: '', 
    price: '', 
    stock_quantity: 0, 
    unit: 'ชิ้น', 
    image_url: '', 
    low_stock_threshold: 5, 
    is_main: false 
});

const emptyProduct = () => ({ 
    name: '', 
    description: '', 
    category_id: '', 
    is_active: true, 
    variants: [emptyVariant()] 
});

const ProductFormPage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const isEdit = !!id;

    const [form, setForm] = useState(emptyProduct());
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const fetchInitialData = async () => {
            try {
                const catRes = await getCategories();
                setCategories(catRes.data.data || []);

                if (isEdit) {
                    const prodRes = await getProductById(id);
                    const prod = prodRes.data.data;
                    setForm({
                        name: prod.product_name || prod.name,
                        description: prod.description || '',
                        category_id: prod.category_id || '',
                        is_active: prod.is_active,
                        variants: prod.variants?.length ? prod.variants : [emptyVariant()]
                    });
                }
            } catch (error) {
                toast.error('โหลดข้อมูลล้มเหลว');
                console.error(error);
            } finally {
                setLoading(false);
            }
        };

        fetchInitialData();
    }, [id, isEdit]);

    const handleVarChange = (idx, key, val) => {
        setForm(f => ({
            ...f,
            variants: f.variants.map((v, i) => i === idx ? { ...v, [key]: val } : v)
        }));
    };

    const handleSetMainInForm = (idx) => {
        setForm(f => ({
            ...f,
            variants: f.variants.map((v, i) => ({ ...v, is_main: i === idx }))
        }));
    };

    const addVariant = () => setForm(f => ({ ...f, variants: [...f.variants, emptyVariant()] }));
    
    const removeVariant = (idx) => {
        if (form.variants.length <= 1) return;
        setForm(f => ({ ...f, variants: f.variants.filter((_, i) => i !== idx) }));
    };

    const handleImageUpload = async (e, varIdx) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
            const res = await uploadImage(file);
            const url = res.data.url || res.data.path || '';
            handleVarChange(varIdx, 'image_url', url);
            toast.success('อัปโหลดรูปสำเร็จ');
        } catch {
            toast.error('อัปโหลดล้มเหลว');
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = { 
                ...form, 
                category_id: form.category_id ? Number(form.category_id) : null 
            };
            
            // Ensure at least one variant is main
            if (payload.variants.length > 0 && !payload.variants.some(v => v.is_main)) {
                payload.variants[0].is_main = true;
            }

            if (isEdit) {
                await updateProduct(id, payload);
                toast.success('แก้ไขสินค้าสำเร็จ');
            } else {
                await createProduct(payload);
                toast.success('เพิ่มสินค้าสำเร็จ');
            }
            navigate('/admin/products');
        } catch (error) {
            toast.error('เกิดข้อผิดพลาด กรุณาลองใหม่');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="admin-page-content" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
                <div className="spinner" style={{ width: 40, height: 40 }} />
            </div>
        );
    }

    return (
        <div className="admin-page-content">
            <div className="admin-page-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <Link to="/admin/products" className="btn btn-secondary btn-sm" style={{ padding: 8 }}>
                        <ChevronLeft size={20} />
                    </Link>
                    <div>
                        <h1 className="admin-page-title">{isEdit ? 'แก้ไขสินค้า' : 'เพิ่มสินค้าใหม่'}</h1>
                        <p className="admin-page-subtitle">จัดการข้อมูลสินค้าและตัวเลือกต่างๆ</p>
                    </div>
                </div>
            </div>

            <div className="card" style={{ maxWidth: 800, margin: '0 auto', padding: '32px' }}>
                <form onSubmit={handleSave}>
                    <div className="form-row">
                        <div className="input-group">
                            <label className="input-label">ชื่อสินค้า *</label>
                            <input 
                                className="input-field" 
                                value={form.name}
                                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                                required 
                                placeholder="เช่น เสื้อยืดลายกราฟิก" 
                            />
                        </div>
                        <div className="input-group">
                            <label className="input-label">หมวดหมู่</label>
                            <select 
                                className="input-field" 
                                value={form.category_id}
                                onChange={e => setForm(f => ({ ...f, category_id: e.target.value }))}
                            >
                                <option value="">-- ไม่ระบุ --</option>
                                {categories.map(c => (
                                    <option key={c.category_id} value={c.category_id}>{c.name}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="input-group">
                        <label className="input-label">คำอธิบาย</label>
                        <textarea 
                            className="input-field" 
                            rows={4} 
                            value={form.description}
                            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                            placeholder="รายละเอียดสินค้าเพิ่มเติม..." 
                        />
                    </div>

                    <div className="input-group">
                        <label className="input-label">สถานะการแสดงผล</label>
                        <select 
                            className="input-field" 
                            value={form.is_active}
                            onChange={e => setForm(f => ({ ...f, is_active: e.target.value === 'true' }))}
                        >
                            <option value="true">เปิดใช้งาน (แสดงหน้าร้าน)</option>
                            <option value="false">ปิดใช้งาน (ซ่อนจากหน้าร้าน)</option>
                        </select>
                    </div>

                    <div className="variants-section">
                        <div className="variants-header">
                            <h4 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Trash2 size={16} /> ตัวเลือกสินค้า (Variants)
                            </h4>
                            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                                อย่างน้อย 1 รายการ
                            </p>
                        </div>

                        {form.variants.map((v, i) => (
                            <div key={i} className="variant-form-card">
                                <div className="variant-form-header">
                                    <span>ตัวเลือกที่ {i + 1}</span>
                                    <div style={{ display: 'flex', gap: 10 }}>
                                        <button 
                                            type="button"
                                            onClick={() => handleSetMainInForm(i)}
                                            className={`btn-star ${v.is_main ? 'active' : ''}`}
                                            title="ตั้งเป็นตัวเลือกหลัก"
                                        >
                                            <Star size={16} fill={v.is_main ? '#AA5DC6' : 'none'} color={v.is_main ? '#AA5DC6' : 'currentColor'} />
                                        </button>
                                        {form.variants.length > 1 && (
                                            <button type="button" className="remove-btn" onClick={() => removeVariant(i)}>
                                                <Trash2 size={14} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                                
                                <div className="variant-form-grid">
                                    <div className="input-group">
                                        <label className="input-label">รหัสสินค้า / SKU</label>
                                        <input 
                                            className="input-field" 
                                            value={v.sku}
                                            onChange={e => handleVarChange(i, 'sku', e.target.value)}
                                            placeholder="เช่น TS-BLUE-L" 
                                        />
                                    </div>
                                    <div className="input-group">
                                        <label className="input-label">ราคา (บาท) *</label>
                                        <input 
                                            type="number" 
                                            className="input-field" 
                                            value={v.price}
                                            onChange={e => handleVarChange(i, 'price', e.target.value)}
                                            required 
                                            placeholder="0.00" 
                                        />
                                    </div>
                                    <div className="input-group">
                                        <label className="input-label">
                                            จำนวนในสต็อก
                                            {v.variant_id && (
                                                <span style={{ fontSize: 10, color: 'var(--accent)', marginLeft: 8 }}>
                                                    (เปลี่ยนที่หน้าสต็อกเท่านั้น)
                                                </span>
                                            )}
                                        </label>
                                        <input 
                                            type="number" 
                                            className="input-field" 
                                            value={v.stock_quantity}
                                            onChange={e => handleVarChange(i, 'stock_quantity', Number(e.target.value))} 
                                            readOnly={!!v.variant_id}
                                            disabled={!!v.variant_id}
                                            style={v.variant_id ? { cursor: 'not-allowed', opacity: 0.7 } : {}}
                                        />
                                    </div>
                                    <div className="input-group">
                                        <label className="input-label">หน่วย</label>
                                        <input 
                                            className="input-field" 
                                            value={v.unit}
                                            onChange={e => handleVarChange(i, 'unit', e.target.value)}
                                            placeholder="ชิ้น / kg / กล่อง" 
                                        />
                                    </div>
                                    <div className="input-group">
                                        <label className="input-label">เกณฑ์แจ้งสต็อกต่ำ</label>
                                        <input 
                                            type="number" 
                                            className="input-field" 
                                            value={v.low_stock_threshold}
                                            onChange={e => handleVarChange(i, 'low_stock_threshold', Number(e.target.value))}
                                            min={0} 
                                        />
                                    </div>
                                </div>

                                <div className="input-group">
                                    <label className="input-label">รูปภาพสินค้า</label>
                                    <div className="image-upload-row">
                                        <input 
                                            className="input-field" 
                                            value={v.image_url}
                                            onChange={e => handleVarChange(i, 'image_url', e.target.value)}
                                            placeholder="URL รูปภาพ" 
                                            style={{ flex: 1 }} 
                                        />
                                        <label className="upload-label">
                                            <Upload size={14} /> อัปโหลด
                                            <input 
                                                type="file" 
                                                accept="image/*"
                                                style={{ display: 'none' }}
                                                onChange={e => handleImageUpload(e, i)} 
                                            />
                                        </label>
                                    </div>
                                    {v.image_url && (
                                        <img src={getImageUrl(v.image_url)} alt="preview" className="image-preview" />
                                    )}
                                </div>
                            </div>
                        ))}

                        <button
                            type="button"
                            className="btn btn-outline"
                            onClick={addVariant}
                            style={{ width: '100%', marginTop: 16, justifyContent: 'center', height: 48 }}
                        >
                            <Plus size={16} /> เพิ่มตัวเลือกสินค้าอื่นๆ
                        </button>
                    </div>

                    <div style={{ display: 'flex', gap: 12, marginTop: 32 }}>
                        <button 
                            type="button" 
                            className="btn btn-secondary" 
                            style={{ flex: 1, height: 52, fontSize: 16 }}
                            onClick={() => navigate('/admin/products')}
                        >
                            ยกเลิก
                        </button>
                        <button 
                            type="submit" 
                            className="btn btn-primary" 
                            style={{ flex: 2, height: 52, fontSize: 16 }}
                            disabled={saving}
                        >
                            {saving ? (
                                <div className="spinner" style={{ width: 20, height: 20 }} />
                            ) : (
                                isEdit ? 'บันทึกการแก้ไขสินค้า' : 'ยืนยันการเพิ่มสินค้า'
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ProductFormPage;
