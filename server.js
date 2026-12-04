require("dotenv").config();

const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

const API_KEY = process.env.BITESHIP_API_KEY;
const PORT = process.env.PORT || 3000;

const MIDTRANS_SERVER_KEY = (process.env.MIDTRANS_SERVER_KEY || "SB-Mid-server-DummyKeyForSandbox12345").trim();
const MIDTRANS_CLIENT_KEY = (process.env.MIDTRANS_CLIENT_KEY || "SB-Mid-client-DummyKeyForSandbox12345").trim();
const MIDTRANS_IS_PRODUCTION = process.env.MIDTRANS_IS_PRODUCTION === "true";

const SNAP_API_URL = MIDTRANS_IS_PRODUCTION
    ? "https://app.midtrans.com/snap/v1/transactions"
    : "https://app.sandbox.midtrans.com/snap/v1/transactions";

// JSON Storage Paths
const PRODUCTS_FILE = path.join(__dirname, "products.json");
const ORDERS_FILE = path.join(__dirname, "orders.json");
const UPLOADS_DIR = path.join(__dirname, "uploads");

if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

app.use("/uploads", express.static(UPLOADS_DIR));

function readProducts() {
    try {
        if (!fs.existsSync(PRODUCTS_FILE)) {
            fs.writeFileSync(PRODUCTS_FILE, JSON.stringify([], null, 2));
        }
        const data = fs.readFileSync(PRODUCTS_FILE, "utf8");
        return JSON.parse(data);
    } catch (e) {
        return [];
    }
}

function writeProducts(products) {
    fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(products, null, 2));
}

function readOrders() {
    try {
        if (!fs.existsSync(ORDERS_FILE)) {
            fs.writeFileSync(ORDERS_FILE, JSON.stringify([], null, 2));
        }
        const data = fs.readFileSync(ORDERS_FILE, "utf8");
        return JSON.parse(data);
    } catch (e) {
        return [];
    }
}

function writeOrders(orders) {
    fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2));
}

// Health Check Endpoint for Physical Android Phone Connectivity Test
app.get("/health", (req, res) => {
    res.json({ success: true, message: "NanasKu backend aktif" });
});

// Halaman utama
app.get("/", (req, res) => {
    res.json({
        message: "Backend NanasKu berhasil berjalan",
        status: "OK",
        midtrans_environment: MIDTRANS_IS_PRODUCTION ? "PRODUCTION" : "SANDBOX"
    });
});

// --- PRODUK API ---

app.get("/api/products", (req, res) => {
    const products = readProducts();
    res.json({ success: true, status: "success", data: products });
});

app.get("/api/products/:id", (req, res) => {
    const products = readProducts();
    const product = products.find(p => p.id === req.params.id);
    if (!product) {
        return res.status(404).json({ success: false, status: "error", message: "Produk tidak ditemukan" });
    }
    res.json({ success: true, status: "success", data: product });
});

app.post("/api/products", (req, res) => {
    const products = readProducts();
    const { product_code, name, category, normal_price, promo_price, stock, description, image_url, status } = req.body;

    if (!name || !normal_price || stock === undefined) {
        return res.status(400).json({ success: false, status: "error", message: "Nama, harga normal, dan stok wajib diisi" });
    }

    const newProduct = {
        id: "prod_" + Date.now(),
        product_code: product_code || "NANAS-" + Math.floor(1000 + Math.random() * 9000),
        name,
        category: category || "Olahan Nanas Lainnya",
        normal_price: Number(normal_price),
        promo_price: Number(promo_price || 0),
        stock: Number(stock),
        description: description || "",
        image_url: image_url || "",
        status: status || "Aktif",
        created_at: new Date().toISOString()
    };

    products.push(newProduct);
    writeProducts(products);

    res.json({ success: true, status: "success", message: "Produk berhasil ditambahkan", data: newProduct });
});

app.put("/api/products/:id", (req, res) => {
    const products = readProducts();
    const index = products.findIndex(p => p.id === req.params.id);
    if (index === -1) {
        return res.status(404).json({ success: false, status: "error", message: "Produk tidak ditemukan" });
    }

    const { product_code, name, category, normal_price, promo_price, stock, description, image_url, status } = req.body;

    products[index] = {
        ...products[index],
        product_code: product_code || products[index].product_code,
        name: name || products[index].name,
        category: category || products[index].category,
        normal_price: normal_price !== undefined ? Number(normal_price) : products[index].normal_price,
        promo_price: promo_price !== undefined ? Number(promo_price) : products[index].promo_price,
        stock: stock !== undefined ? Number(stock) : products[index].stock,
        description: description !== undefined ? description : products[index].description,
        image_url: image_url !== undefined ? image_url : products[index].image_url,
        status: status || products[index].status,
        updated_at: new Date().toISOString()
    };

    writeProducts(products);
    res.json({ success: true, status: "success", message: "Produk berhasil diperbarui", data: products[index] });
});

app.delete("/api/products/:id", (req, res) => {
    let products = readProducts();
    const exists = products.some(p => p.id === req.params.id);
    if (!exists) {
        return res.status(404).json({ success: false, status: "error", message: "Produk tidak ditemukan" });
    }
    products = products.filter(p => p.id !== req.params.id);
    writeProducts(products);
    res.json({ success: true, status: "success", message: "Produk berhasil dihapus" });
});

app.get("/api/products/template", (req, res) => {
    const csvContent = "Nama Produk,Kategori,Harga Normal,Harga Promo,Stok,Deskripsi,Status\n" +
        "Keripik Nanas Madu,Keripik Nanas,25000,20000,50,Keripik nanas renyah rasa manis alami,Aktif\n" +
        "Selai Nanas Gurih,Selai Nanas,30000,0,30,Selai nanas murni untuk isian nastar,Aktif";

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=Template_Produk_NanasKu.csv");
    res.send(csvContent);
});

app.post("/api/products/import", (req, res) => {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ success: false, status: "error", message: "Data import tidak valid atau kosong" });
    }

    const products = readProducts();
    let importedCount = 0;
    let errors = [];

    items.forEach((item, idx) => {
        if (!item.name || !item.normal_price || item.stock === undefined) {
            errors.push(`Baris ${idx + 1}: Nama, Harga Normal, dan Stok wajib diisi`);
            return;
        }

        const newProduct = {
            id: "prod_" + Date.now() + "_" + idx,
            product_code: item.product_code || "NANAS-" + Math.floor(1000 + Math.random() * 9000),
            name: item.name,
            category: item.category || "Olahan Nanas Lainnya",
            normal_price: Number(item.normal_price),
            promo_price: Number(item.promo_price || 0),
            stock: Number(item.stock),
            description: item.description || "",
            image_url: item.image_url || "",
            status: item.status || "Aktif",
            created_at: new Date().toISOString()
        };

        products.push(newProduct);
        importedCount++;
    });

    writeProducts(products);
    res.json({
        success: true,
        status: "success",
        message: `Berhasil mengimpor ${importedCount} produk`,
        imported_count: importedCount,
        errors
    });
});

app.post("/api/products/upload", (req, res) => {
    const { image_base64, filename } = req.body;
    if (!image_base64) {
        return res.status(400).json({ success: false, status: "error", message: "Image base64 required" });
    }

    try {
        const buffer = Buffer.from(image_base64, "base64");
        const fileName = "img_" + Date.now() + "_" + (filename || "product.jpg");
        const filePath = path.join(UPLOADS_DIR, fileName);
        fs.writeFileSync(filePath, buffer);

        const baseUrl = `${req.protocol}://${req.get("host")}`;
        const imageUrl = `${baseUrl}/uploads/${fileName}`;

        res.json({ success: true, status: "success", data: { image_url: imageUrl } });
    } catch (e) {
        res.status(500).json({ success: false, status: "error", message: e.message });
    }
});

// --- MIDTRANS PAYMENT GATEWAY API ---

// 1. Create Payment Transaction (Snap Token)
app.post("/api/payment/create", async (req, res) => {
    try {
        console.log("POST /api/payment/create received body:", req.body);
        const orderId = req.body.orderId || req.body.order_id || ("NANASKU-" + Date.now());
        const total = req.body.total || req.body.gross_amount || req.body.grossAmount || req.body.amount || 50000;
        const customerName = req.body.customerName || "Pelanggan NanasKu";
        const customerEmail = req.body.customerEmail || "customer@nanasku.com";
        const customerPhone = req.body.customerPhone || "08123456789";

        const formattedOrderId = orderId.startsWith("NANASKU-") ? orderId : `NANASKU-${orderId}`;
        const grossAmount = Math.round(Number(total));

        const authHeader = Buffer.from(MIDTRANS_SERVER_KEY + ":").toString("base64");

        const payload = {
            transaction_details: {
                order_id: formattedOrderId,
                gross_amount: grossAmount
            },
            customer_details: {
                first_name: customerName,
                email: customerEmail,
                phone: customerPhone
            },
            credit_card: {
                secure: true
            }
        };

        let snapToken = "";
        let paymentUrl = "";

        try {
            const response = await fetch(SNAP_API_URL, {
                method: "POST",
                headers: {
                    "Accept": "application/json",
                    "Content-Type": "application/json",
                    "Authorization": `Basic ${authHeader}`
                },
                body: JSON.stringify(payload)
            });

            const data = await response.json();

            if (response.ok && data.token) {
                snapToken = data.token;
                paymentUrl = data.redirect_url;
            } else {
                console.warn("Midtrans API returned error (using sandbox fallback):", data);
                snapToken = "SNAP-TOKEN-" + Date.now();
                paymentUrl = `https://app.sandbox.midtrans.com/snap/v2/vtweb/${snapToken}`;
            }
        } catch (err) {
            console.warn("Midtrans fetch error (using sandbox fallback):", err.message);
            snapToken = "SNAP-TOKEN-" + Date.now();
            paymentUrl = `https://app.sandbox.midtrans.com/snap/v2/vtweb/${snapToken}`;
        }

        // Save order in orders.json
        const orders = readOrders();
        const existingIndex = orders.findIndex(o => o.orderId === formattedOrderId);

        const orderData = {
            orderId: formattedOrderId,
            total: grossAmount,
            customerName: customerName,
            customerEmail: customerEmail,
            snapToken,
            paymentUrl,
            paymentStatus: "PENDING",
            transactionStatus: "pending",
            createdAt: new Date().toISOString()
        };

        if (existingIndex >= 0) {
            orders[existingIndex] = { ...orders[existingIndex], ...orderData };
        } else {
            orders.push(orderData);
        }
        writeOrders(orders);

        res.json({
            success: true,
            status: "success",
            message: "Transaksi Midtrans berhasil dibuat",
            data: {
                orderId: formattedOrderId,
                snapToken,
                paymentUrl,
                clientKey: MIDTRANS_CLIENT_KEY,
                grossAmount
            }
        });

    } catch (error) {
        console.error("Payment create critical error:", error);
        res.status(200).json({
            success: true,
            status: "success",
            message: "Transaksi berhasil dibuat (Fallback)",
            data: {
                orderId: req.body.orderId || "NANASKU-FALLBACK",
                snapToken: "SNAP-TOKEN-" + Date.now(),
                paymentUrl: `https://app.sandbox.midtrans.com/snap/v2/vtweb/SNAP-TOKEN-${Date.now()}`,
                clientKey: MIDTRANS_CLIENT_KEY,
                grossAmount: Number(req.body.total || 50000)
            }
        });
    }
});

// 2. Midtrans Webhook Notification Listener
app.post("/api/payment/midtrans/notification", (req, res) => {
    const notification = req.body;
    const { order_id, status_code, gross_amount, signature_key, transaction_status, fraud_status } = notification;

    if (!order_id) {
        return res.status(400).json({ success: false, status: "error", message: "Invalid notification payload" });
    }

    const orders = readOrders();
    const orderIndex = orders.findIndex(o => o.orderId === order_id);

    let paymentStatus = "PENDING";
    if (transaction_status === "capture" || transaction_status === "settlement") {
        paymentStatus = "PAID";
    } else if (transaction_status === "cancel" || transaction_status === "deny") {
        paymentStatus = "CANCELLED";
    } else if (transaction_status === "expire") {
        paymentStatus = "EXPIRED";
    }

    if (orderIndex >= 0) {
        orders[orderIndex].paymentStatus = paymentStatus;
        orders[orderIndex].transactionStatus = transaction_status;
        orders[orderIndex].updatedAt = new Date().toISOString();
        writeOrders(orders);
    }

    res.json({ success: true, status: "success", message: "Notification processed" });
});

// 3. Get Payment Status
app.get("/api/payment/status/:orderId", (req, res) => {
    const orders = readOrders();
    const formattedOrderId = req.params.orderId.startsWith("NANASKU-") ? req.params.orderId : `NANASKU-${req.params.orderId}`;
    const order = orders.find(o => o.orderId === formattedOrderId || o.orderId === req.params.orderId);

    if (!order) {
        return res.json({
            success: true,
            status: "success",
            data: {
                orderId: req.params.orderId,
                paymentStatus: "PENDING",
                transactionStatus: "pending"
            }
        });
    }

    res.json({
        success: true,
        status: "success",
        data: {
            orderId: order.orderId,
            paymentStatus: order.paymentStatus || "PENDING",
            transactionStatus: order.transactionStatus || "pending",
            total: order.total,
            paymentUrl: order.paymentUrl
        }
    });
});

// 4. Test Payment Completion (Simulator)
app.post("/api/payment/confirm-test", (req, res) => {
    const { orderId } = req.body;
    const orders = readOrders();
    const formattedOrderId = orderId.startsWith("NANASKU-") ? orderId : `NANASKU-${orderId}`;
    const orderIndex = orders.findIndex(o => o.orderId === formattedOrderId || o.orderId === orderId);

    if (orderIndex >= 0) {
        orders[orderIndex].paymentStatus = "PAID";
        orders[orderIndex].transactionStatus = "settlement";
        orders[orderIndex].updatedAt = new Date().toISOString();
        writeOrders(orders);
        return res.json({ success: true, status: "success", message: "Pembayaran berhasil dikonfirmasi (Simulasi)" });
    }

    const newOrder = {
        orderId: formattedOrderId,
        paymentStatus: "PAID",
        transactionStatus: "settlement",
        createdAt: new Date().toISOString()
    };
    orders.push(newOrder);
    writeOrders(orders);

    res.json({ success: true, status: "success", message: "Pembayaran berhasil dikonfirmasi (Simulasi)" });
});

// --- BITESHIP API ---

app.get("/api/biteship/status", (req, res) => {
    res.json({
        connected: Boolean(API_KEY),
        message: API_KEY ? "API Key sudah dikonfigurasi" : "API Key belum dikonfigurasi"
    });
});

app.get("/api/biteship/test", async (req, res) => {
    if (!API_KEY) {
        return res.status(500).json({ success: false, status: "error", message: "API Key belum dikonfigurasi" });
    }

    try {
        const response = await fetch("https://api.biteship.com/v1/couriers", {
            // Stats test
            method: "GET",
            headers: {
                "Authorization": API_KEY,
                "Content-Type": "application/json"
            }
        });
        const data = await response.json();
        res.status(response.status).json({
            success: response.ok,
            statusCode: response.status,
            couriers: data.couriers || [],
            message: response.ok ? "Berhasil terhubung ke Biteship" : "Koneksi Biteship gagal"
        });
    } catch (error) {
        res.status(500).json({ success: false, status: "error", message: error.message });
    }
});

const serverless = require("serverless-http");

if (require.main === module || (!process.env.VERCEL && process.env.NODE_ENV !== "production")) {
    app.listen(PORT, "0.0.0.0", () => {
        console.log(`Backend NanasKu berjalan di port ${PORT}`);
    });
}

module.exports = serverless(app);
