const path = require("path");

require("dotenv").config({
  path: path.resolve(__dirname, ".env"),
});
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const db = require("./models");
const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/user");
const clientRoutes = require("./routes/client");
const fornisseurRoutes = require("./routes/fornisseur");
const produitRoutes = require("./routes/produit");

const devisRoutes = require("./routes/devis");
const analyticsRoutes = require("./routes/analytics");
const bonLivraison = require("./routes/bonLivraison");
const facture = require("./routes/facture");
const factureAchatRoutes = require("./routes/factureAchat");

const reportRoutes = require("./routes/reports");

const seedAdmin = require("./utils/seedAdmin");

const app = express();
const PORT = process.env.PORT || 5000;

// CORS configuration
const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps, curl requests, etc.)
    if (!origin || origin.startsWith("file://")) {
      return callback(null, true);
    }
    // List of allowed origins
    const allowedOrigins = [
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://127.0.0.1:5000",
      "http://localhost:4173",
      "http://127.0.0.1:4173",
    ];

    // Add production domains if defined
    if (process.env.FRONTEND_URL) {
      allowedOrigins.push(process.env.FRONTEND_URL);
    }
    if (process.env.FRONTEND_WWW_URL) {
      allowedOrigins.push(process.env.FRONTEND_WWW_URL);
    }

    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      console.warn(`CORS blocked request from origin: ${origin}`);
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true,
  optionsSuccessStatus: 200,
};

// Apply CORS middleware - this handles preflight requests automatically
app.use(cors(corsOptions));
// Your other middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(bodyParser.json());

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/clients", clientRoutes);
app.use("/api/fornisseurs", fornisseurRoutes);
app.use("/api/produits", produitRoutes);

app.use("/api/devis", devisRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/bonlivraisons", bonLivraison);
app.use("/api/factures", facture);
app.use("/api/factures-achat", factureAchatRoutes);
app.use("/api/reports", reportRoutes);

// Health check
app.get("/", (req, res) => res.json({ message: "API running" }));

// Error handling for CORS
app.use((err, req, res, next) => {
  if (err.message === "Not allowed by CORS") {
    return res.status(403).json({
      error: "CORS policy denied this request",
    });
  }
  next(err);
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({
    error: "Internal server error",
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Database connection and server startup
(async () => {
  try {
    await db.sequelize.authenticate();
    console.log("DB connected");

    // 🔥 ADD THIS LINE to create tables
    await db.sequelize.sync();
    console.log("Database models synchronized");

    // Existing DBs may still have INT/DECIMAL qty columns; sync() does not alter them
    try {
      await db.sequelize.query(
        "ALTER TABLE bon_livraison_produits MODIFY COLUMN quantite FLOAT NOT NULL DEFAULT 1",
      );
      await db.sequelize.query(
        "ALTER TABLE bon_livraison_produits MODIFY COLUMN delivered_quantity FLOAT DEFAULT 0",
      );
      console.log("bon_livraison_produits quantity columns set to FLOAT");
    } catch (alterErr) {
      console.warn(
        "Could not alter bon_livraison_produits quantity columns:",
        alterErr.message,
      );
    }

    // sync() does not alter existing invoice quantity columns
    try {
      await db.sequelize.query(
        "ALTER TABLE facture_produits MODIFY COLUMN quantite DECIMAL(10, 4) NOT NULL DEFAULT 1",
      );
      console.log("facture_produits quantity column set to DECIMAL(10, 4)");
    } catch (alterErr) {
      console.warn(
        "Could not alter facture_produits quantity column:",
        alterErr.message,
      );
    }

    // Ensure factures.cheque_number column exists on existing DBs
    try {
      const [cols] = await db.sequelize.query(
        "SHOW COLUMNS FROM factures LIKE 'cheque_number'",
      );
      if (cols.length === 0) {
        await db.sequelize.query(
          "ALTER TABLE factures ADD COLUMN cheque_number VARCHAR(100) NULL AFTER payment_type",
        );
        console.log("factures.cheque_number column added");
      }
      await db.sequelize.query(
        "ALTER TABLE factures MODIFY COLUMN payment_type ENUM('espece','cheque','virement','carte','effet','multiple','non_paye') NOT NULL DEFAULT 'non_paye'",
      );
      await db.sequelize.query(
        `ALTER TABLE ${db.Advancement.getTableName()} MODIFY COLUMN paymentMethod ENUM('espece','cheque','virement','carte','effet') NOT NULL DEFAULT 'espece'`,
      );
    } catch (alterErr) {
      console.warn(
        "Could not ensure factures.cheque_number column:",
        alterErr.message,
      );
    }

    // Ensure purchase invoices can store cheque numbers on existing databases
    try {
      const [cols] = await db.sequelize.query(
        "SHOW COLUMNS FROM factures_achat LIKE 'cheque_number'",
      );
      if (cols.length === 0) {
        await db.sequelize.query(
          "ALTER TABLE factures_achat ADD COLUMN cheque_number VARCHAR(100) NULL AFTER payment_type",
        );
        console.log("factures_achat.cheque_number column added");
      }
    } catch (alterErr) {
      console.warn(
        "Could not ensure factures_achat.cheque_number column:",
        alterErr.message,
      );
    }

    // Ensure facture_produits precision columns
    try {
      await db.sequelize.query(
        "ALTER TABLE facture_produits MODIFY COLUMN quantite DECIMAL(14,6) NOT NULL DEFAULT 1",
      );
      await db.sequelize.query(
        "ALTER TABLE facture_produits MODIFY COLUMN prix_unitaire DECIMAL(14,6) NOT NULL",
      );
      await db.sequelize.query(
        "ALTER TABLE facture_produits MODIFY COLUMN total_ligne DECIMAL(14,6) NOT NULL",
      );
      console.log(
        "facture_produits precision columns updated to DECIMAL(14,6)",
      );
    } catch (alterErr) {
      console.warn(
        "Could not alter facture_produits precision columns:",
        alterErr.message,
      );
    }

    // Keep purchase invoice line precision aligned with the model
    try {
      await db.sequelize.query(
        "ALTER TABLE facture_achat_produits MODIFY COLUMN quantite DECIMAL(14,6) NOT NULL DEFAULT 1",
      );
      await db.sequelize.query(
        "ALTER TABLE facture_achat_produits MODIFY COLUMN prix_unitaire DECIMAL(14,6) NOT NULL",
      );
      await db.sequelize.query(
        "ALTER TABLE facture_achat_produits MODIFY COLUMN total_ligne DECIMAL(14,6) NOT NULL",
      );
      console.log(
        "facture_achat_produits precision columns updated to DECIMAL(14,6)",
      );
    } catch (alterErr) {
      console.warn(
        "Could not alter facture_achat_produits precision columns:",
        alterErr.message,
      );
    }

    // 🔥 SEED ADMIN USER HERE
    await seedAdmin();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server started at http://127.0.0.1:${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
})();
