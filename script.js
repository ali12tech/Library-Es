// ----------------------------------------------------
// Authentication & Security (Local Password Protection)
// ----------------------------------------------------
const SYSTEM_PASSWORD = "123"; // يمكنك تغيير كلمة المرور هنا

function checkAuthStatus() {
    const isAuthenticated = localStorage.getItem("isSystemAuthenticated");
    const authOverlay = document.getElementById("authOverlay");

    if (isAuthenticated === "true") {
        if (authOverlay) authOverlay.classList.add("hidden");
        initRealtimeListeners(); // تشغيل الاستماع لقاعدة البيانات بعد نجاح الدخول
    } else {
        if (authOverlay) authOverlay.classList.remove("hidden");
    }
}

function handleLogin(e) {
    e.preventDefault();
    const passwordInput = document.getElementById("loginPassword");
    const errorMsg = document.getElementById("loginError");

    if (passwordInput.value === SYSTEM_PASSWORD) {
        localStorage.setItem("isSystemAuthenticated", "true");
        document.getElementById("authOverlay").classList.add("hidden");
        initRealtimeListeners();
        passwordInput.value = "";
        errorMsg.classList.add("hidden");
    } else {
        errorMsg.classList.remove("hidden");
        passwordInput.classList.add("border-red-500");
    }
}

function logout() {
    localStorage.removeItem("isSystemAuthenticated");
    location.reload();
}

// ----------------------------------------------------
// Firestore Collections Setup
// ----------------------------------------------------
const productsCol = db.collection("products");
const salesCol = db.collection("salesInvoices");

// Global Application State
let products = [];
let sales = [];
let posCart = [];
let currentBase64Image = "";

// ----------------------------------------------------
// Currency Formatter Helper (Syrian Pound / ل.س)
// ----------------------------------------------------
function formatCurrency(amount) {
    const numericAmount = Number(amount) || 0;
    return numericAmount.toLocaleString('en-US', { 
        minimumFractionDigits: 2, 
        maximumFractionDigits: 2 
    }) + ' ل.س';
}

// ----------------------------------------------------
// Initial Load & Real-time Listeners
// ----------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
    checkAuthStatus();
    initClock();
    initImageUploadListener();
});

function initRealtimeListeners() {
    // مزامنة المنتجات لحظياً
    productsCol.onSnapshot(snapshot => {
        products = snapshot.docs.map(doc => ({
            docId: doc.id,
            ...doc.data()
        }));
        renderProductsTable(products);
        updateProductStats();
        populatePosDropdown();
    }, err => console.error("Products Sync Error:", err));

    // مزامنة فواتير المبيعات لحظياً
    salesCol.onSnapshot(snapshot => {
        sales = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
                docId: doc.id,
                invoiceId: data.id || data.invoiceId || doc.id,
                date: data.date || '',
                total: data.total || 0,
                items: data.items || [],
                createdAt: data.timestamp || data.createdAt
            };
        });
        renderSalesTable(sales);
        updateSalesStats();
    }, err => console.error("Sales Sync Error:", err));
}

// ----------------------------------------------------
// Clock & UI Helpers
// ----------------------------------------------------
function initClock() {
    const updateTime = () => {
        const now = new Date();
        const clockEl = document.getElementById("statClock");
        const dateEl = document.getElementById("statDayDate");

        if (clockEl) {
            clockEl.textContent = now.toLocaleTimeString('ar-SY');
        }
        if (dateEl) {
            const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
            dateEl.textContent = now.toLocaleDateString('ar-SY', options);
        }
    };
    updateTime();
    setInterval(updateTime, 1000);
}

function toggleDarkMode() {
    const html = document.documentElement;
    const isDark = html.classList.toggle('dark');
    
    const iconEl = document.getElementById('themeIcon');
    const textEl = document.getElementById('themeText');
    
    if (iconEl) {
        iconEl.className = isDark ? 'fa-solid fa-sun text-amber-400' : 'fa-solid fa-moon text-amber-500';
    }
    if (textEl) {
        textEl.textContent = isDark ? 'الوضع الفاتح' : 'الوضع الداكن';
    }
}

function switchTab(tab) {
    const pView = document.getElementById('productsView');
    const sView = document.getElementById('salesView');
    const pBtn = document.getElementById('tabProductsBtn');
    const sBtn = document.getElementById('tabSalesBtn');

    if (tab === 'products') {
        pView.classList.remove('hidden');
        sView.classList.add('hidden');
        pBtn.className = "px-5 py-2 rounded-xl text-sm font-bold transition-all bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm";
        sBtn.className = "px-5 py-2 rounded-xl text-sm font-bold transition-all text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white";
    } else {
        pView.classList.add('hidden');
        sView.classList.remove('hidden');
        sBtn.className = "px-5 py-2 rounded-xl text-sm font-bold transition-all bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm";
        pBtn.className = "px-5 py-2 rounded-xl text-sm font-bold transition-all text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white";
    }
}

// ----------------------------------------------------
// Image Upload & Conversion (Compress to Base64)
// ----------------------------------------------------
function initImageUploadListener() {
    const imgInput = document.getElementById('productImageInput');
    if (!imgInput) return;

    imgInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(evt) {
                const img = new Image();
                img.onload = function() {
                    const canvas = document.createElement('canvas');
                    const MAX_WIDTH = 300;
                    const scaleFactor = MAX_WIDTH / img.width;
                    canvas.width = MAX_WIDTH;
                    canvas.height = img.height * scaleFactor;

                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

                    currentBase64Image = canvas.toDataURL('image/jpeg', 0.7);
                    
                    const preview = document.getElementById('imagePreview');
                    const container = document.getElementById('imagePreviewContainer');
                    if (preview && container) {
                        preview.src = currentBase64Image;
                        container.classList.remove('hidden');
                    }
                };
                img.src = evt.target.result;
            };
            reader.readAsDataURL(file);
        }
    });
}

// ----------------------------------------------------
// Product CRUD Operations
// ----------------------------------------------------
function renderProductsTable(list) {
    const tbody = document.getElementById('productsTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-6 text-center text-slate-400">لا توجد منتجات مسجلة حالياً</td></tr>`;
        return;
    }

    list.forEach(p => {
        const tr = document.createElement('tr');
        tr.className = "hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors";
        
        const imgHtml = p.image 
            ? `<img src="${p.image}" class="w-10 h-10 object-cover rounded-xl border border-slate-200 dark:border-slate-700">`
            : `<div class="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-400 text-xs"><i class="fa-solid fa-image"></i></div>`;

        tr.innerHTML = `
            <td class="p-3 sm:p-4 font-bold text-slate-400">#${p.id || '---'}</td>
            <td class="p-3 sm:p-4 hidden md:table-cell">${imgHtml}</td>
            <td class="p-3 sm:p-4 font-bold text-slate-800 dark:text-slate-100">${p.name}</td>
            <td class="p-3 sm:p-4 font-mono text-slate-500 dark:text-slate-400">${formatCurrency(p.wholesalePrice)}</td>
            <td class="p-3 sm:p-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">${formatCurrency(p.retailPrice)}</td>
            <td class="p-3 sm:p-4 text-center">
                <div class="flex items-center justify-center gap-2">
                    <button onclick="editProduct('${p.docId}')" class="p-2 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/40 rounded-xl transition-colors" title="تعديل"><i class="fa-solid fa-pen-to-square"></i></button>
                    <button onclick="deleteProduct('${p.docId}')" class="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/40 rounded-xl transition-colors" title="حذف"><i class="fa-solid fa-trash-can"></i></button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function updateProductStats() {
    const totalEl = document.getElementById('statTotalProducts');
    if (totalEl) totalEl.textContent = products.length;
}

function openModal(editDocId = null) {
    const modal = document.getElementById('productModal');
    const form = document.getElementById('productForm');
    const title = document.getElementById('modalTitle');
    const icon = document.getElementById('modalHeaderIcon');
    const previewContainer = document.getElementById('imagePreviewContainer');
    
    if (!modal) return;
    form.reset();
    currentBase64Image = "";
    document.getElementById('productId').value = "";
    if (previewContainer) previewContainer.classList.add('hidden');

    if (editDocId) {
        const p = products.find(prod => prod.docId === editDocId);
        if (p) {
            title.textContent = "تعديل بيانات المنتج";
            icon.className = "fa-solid fa-pen-to-square";
            document.getElementById('productId').value = p.docId;
            document.getElementById('productName').value = p.name;
            document.getElementById('wholesalePrice').value = p.wholesalePrice;
            document.getElementById('retailPrice').value = p.retailPrice;
            if (p.image) {
                currentBase64Image = p.image;
                const imgEl = document.getElementById('imagePreview');
                if (imgEl) imgEl.src = p.image;
                if (previewContainer) previewContainer.classList.remove('hidden');
            }
        }
    } else {
        title.textContent = "إضافة منتج جديد";
        icon.className = "fa-solid fa-box-open";
    }

    modal.classList.remove('hidden');
}

function closeModal() {
    const modal = document.getElementById('productModal');
    if (modal) modal.classList.add('hidden');
}

async function saveProduct(e) {
    e.preventDefault();
    const saveBtn = document.getElementById('saveProductBtn');
    const originalContent = saveBtn.innerHTML;

    saveBtn.disabled = true;
    saveBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin ml-2"></i><span>جاري الحفظ...</span>`;

    const docId = document.getElementById('productId').value;
    const name = document.getElementById('productName').value.trim();
    const wholesalePrice = parseFloat(document.getElementById('wholesalePrice').value) || 0;
    const retailPrice = parseFloat(document.getElementById('retailPrice').value) || 0;

    try {
        if (docId) {
            const target = products.find(p => p.docId === docId);
            await productsCol.doc(docId).update({
                name,
                wholesalePrice,
                retailPrice,
                image: currentBase64Image || (target ? target.image || "" : "")
            });
        } else {
            const newId = products.length > 0 ? Math.max(...products.map(p => p.id || 0)) + 1 : 101;
            await productsCol.add({
                id: newId,
                name,
                wholesalePrice,
                retailPrice,
                image: currentBase64Image,
                createdAt: new Date()
            });
        }
        closeModal();
    } catch (err) {
        alert("حدث خطأ أثناء حفظ البيانات في Firebase");
        console.error(err);
    } finally {
        saveBtn.disabled = false;
        saveBtn.innerHTML = originalContent;
    }
}

function editProduct(docId) {
    openModal(docId);
}

async function deleteProduct(docId) {
    if (confirm("هل أنت تأكد من رغبتك في حذف هذا المنتج؟")) {
        try {
            await productsCol.doc(docId).delete();
        } catch (err) {
            alert("حدث خطأ أثناء حذف المنتج");
            console.error(err);
        }
    }
}

function handleSearchAndSort() {
    const query = document.getElementById('searchInput').value.toLowerCase().trim();
    const sortVal = document.getElementById('sortSelect').value;

    let filtered = products.filter(p => 
        (p.name && p.name.toLowerCase().includes(query)) || 
        String(p.id).includes(query)
    );

    if (sortVal === 'az') {
        filtered.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    } else if (sortVal === 'za') {
        filtered.sort((a, b) => b.name.localeCompare(a.name, 'ar'));
    }

    renderProductsTable(filtered);
}

// ----------------------------------------------------
// POS Calculator & Sales Logic
// ----------------------------------------------------
function populatePosDropdown() {
    const select = document.getElementById('posProductSelect');
    if (!select) return;
    select.innerHTML = '<option value="">-- اختر من قائمة المنتجات --</option>';
    products.forEach(p => {
        select.innerHTML += `<option value="${p.docId}">${p.name} - (${formatCurrency(p.retailPrice)})</option>`;
    });
}

function openPosModal() {
    posCart = [];
    renderPosCart();
    const posModal = document.getElementById('posModal');
    if (posModal) posModal.classList.remove('hidden');
}

function closePosModal() {
    const posModal = document.getElementById('posModal');
    if (posModal) posModal.classList.add('hidden');
}

function addItemToPosCart() {
    const select = document.getElementById('posProductSelect');
    const docId = select.value;
    if (!docId) return;

    const prod = products.find(p => p.docId === docId);
    if (!prod) return;

    const existing = posCart.find(item => item.docId === docId);
    if (existing) {
        existing.qty += 1;
    } else {
        posCart.push({
            docId: prod.docId,
            name: prod.name,
            price: prod.retailPrice,
            qty: 1
        });
    }
    renderPosCart();
}

function updatePosQty(index, delta) {
    if (posCart[index]) {
        posCart[index].qty += delta;
        if (posCart[index].qty <= 0) {
            posCart.splice(index, 1);
        }
        renderPosCart();
    }
}

function removePosItem(index) {
    posCart.splice(index, 1);
    renderPosCart();
}

function renderPosCart() {
    const tbody = document.getElementById('posCartBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    let grandTotal = 0;

    posCart.forEach((item, index) => {
        const itemTotal = item.price * item.qty;
        grandTotal += itemTotal;

        const tr = document.createElement('tr');
        tr.className = "border-b dark:border-slate-700/60";
        tr.innerHTML = `
            <td class="p-2.5 font-bold">${item.name}</td>
            <td class="p-2.5 font-mono">${formatCurrency(item.price)}</td>
            <td class="p-2.5 text-center">
                <div class="inline-flex items-center gap-1">
                    <button onclick="updatePosQty(${index}, -1)" class="w-6 h-6 rounded bg-slate-200 dark:bg-slate-700 font-bold hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors">-</button>
                    <span class="px-2 font-bold">${item.qty}</span>
                    <button onclick="updatePosQty(${index}, 1)" class="w-6 h-6 rounded bg-slate-200 dark:bg-slate-700 font-bold hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors">+</button>
                </div>
            </td>
            <td class="p-2.5 font-mono font-bold text-emerald-600 dark:text-emerald-400">${formatCurrency(itemTotal)}</td>
            <td class="p-2.5 text-center">
                <button onclick="removePosItem(${index})" class="text-red-500 hover:text-red-700 p-1"><i class="fa-solid fa-xmark"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    const grandTotalEl = document.getElementById('posGrandTotal');
    if (grandTotalEl) grandTotalEl.textContent = formatCurrency(grandTotal);
}

async function checkoutPosInvoice() {
    if (posCart.length === 0) {
        alert("السلة فارغة، يرجى إضافة منتجات أولاً.");
        return;
    }

    const total = posCart.reduce((sum, item) => sum + (item.price * item.qty), 0);
    const invoiceId = "INV-" + Math.floor(100000 + Math.random() * 900000);

    const invoiceData = {
        id: invoiceId,
        date: new Date().toLocaleString('ar-SY'),
        items: posCart.map(item => ({
            id: item.docId,
            name: item.name,
            price: item.price,
            qty: item.qty
        })),
        total: total,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    };

    try {
        await salesCol.add(invoiceData);
        closePosModal();
        showInvoiceDetails({
            invoiceId: invoiceData.id,
            date: invoiceData.date,
            items: posCart,
            total: invoiceData.total
        });
    } catch (err) {
        alert("حدث خطأ أثناء حفظ الفاتورة");
        console.error(err);
    }
}

// ----------------------------------------------------
// Sales & Invoices View
// ----------------------------------------------------
function renderSalesTable(list) {
    const tbody = document.getElementById('salesTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-slate-400">لا توجد فواتير صادرة بعد</td></tr>`;
        return;
    }

    list.forEach(inv => {
        const itemCount = inv.items ? inv.items.reduce((acc, i) => acc + i.qty, 0) : 0;
        const tr = document.createElement('tr');
        tr.className = "hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors";
        
        tr.innerHTML = `
            <td class="p-3 sm:p-4 font-mono font-bold text-blue-600 dark:text-blue-400">${inv.invoiceId}</td>
            <td class="p-3 sm:p-4 text-slate-500 dark:text-slate-400">${inv.date}</td>
            <td class="p-3 sm:p-4 font-bold">${itemCount} مادة</td>
            <td class="p-3 sm:p-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">${formatCurrency(inv.total)}</td>
            <td class="p-3 sm:p-4 text-center">
                <button onclick="handleViewInvoice('${inv.docId}')" class="px-3 py-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs transition-colors">
                    <i class="fa-solid fa-eye ml-1"></i> عرض الفاتورة
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function handleViewInvoice(docId) {
    const inv = sales.find(s => s.docId === docId);
    if (inv) {
        showInvoiceDetails(inv);
    }
}

function updateSalesStats() {
    const totalRev = sales.reduce((sum, inv) => sum + (inv.total || 0), 0);
    const revEl = document.getElementById('statTotalSalesRevenue');
    const invEl = document.getElementById('statTotalInvoices');
    
    if (revEl) revEl.textContent = formatCurrency(totalRev);
    if (invEl) invEl.textContent = sales.length;
}

function showInvoiceDetails(inv) {
    const idEl = document.getElementById('invModalId');
    const dateEl = document.getElementById('invModalDate');
    const totalEl = document.getElementById('invModalTotal');
    const modalEl = document.getElementById('invoiceDetailModal');

    if (idEl) idEl.textContent = inv.invoiceId;
    if (dateEl) dateEl.textContent = inv.date;

    const tbody = document.getElementById('invModalItemsBody');
    if (tbody) {
        tbody.innerHTML = '';

        if (inv.items) {
            inv.items.forEach(item => {
                const tr = document.createElement('tr');
                tr.className = "border-b dark:border-slate-700/60";
                tr.innerHTML = `
                    <td class="py-2 font-bold text-slate-800 dark:text-slate-200">${item.name}</td>
                    <td class="py-2 text-slate-600 dark:text-slate-400">${item.qty}</td>
                    <td class="py-2 font-mono text-slate-600 dark:text-slate-400">${formatCurrency(item.price)}</td>
                    <td class="py-2 font-mono font-bold text-slate-800 dark:text-slate-200">${formatCurrency(item.price * item.qty)}</td>
                `;
                tbody.appendChild(tr);
            });
        }
    }

    if (totalEl) totalEl.textContent = formatCurrency(inv.total);
    if (modalEl) modalEl.classList.remove('hidden');
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then((reg) => console.log('Service Worker registered successfully', reg))
      .catch((err) => console.log('Service Worker registration failed', err));
  });
}

function closeInvoiceModal() {
    const modalEl = document.getElementById('invoiceDetailModal');
    if (modalEl) modalEl.classList.add('hidden');
}
