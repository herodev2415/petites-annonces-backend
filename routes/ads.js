import express from "express";
import db from "../config/db.js";
import jwt from "jsonwebtoken";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const router = express.Router();

// Chemin absolu pour uploads
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const UPLOADS_PATH = join(__dirname, "../uploads");

// --- Middleware JWT ---
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) return res.status(401).json({ message: "Token manquant" });

  jwt.verify(token, process.env.JWT_SECRET || "monsupersecret123", (err, user) => {
    if (err) return res.status(403).json({ message: "Token invalide" });
    req.user = user;
    next();
  });
};

// --- Multer configuration ---
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_PATH),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({ storage });

// --- CREATE ---
router.post("/", authenticateToken, upload.array("images", 5), (req, res) => {
  try {
    const { title, description, price, category, location, status, contact } = req.body;

    if (!title || !description || !price) {
      return res.status(400).json({ message: "Champs manquants : title, description, price" });
    }

    const priceVal = parseFloat(price);
    if (isNaN(priceVal)) return res.status(400).json({ message: "Prix invalide" });

    const images = req.files ? req.files.map(file => file.filename) : [];
    const imagesJSON = JSON.stringify(images); // Toujours JSON, même vide

    const categoryVal = category || "Autre";
    const statusVal = status || "active";

    db.query(
      `INSERT INTO ads 
       (user_id, title, description, price, images, category, location, status, contact, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [req.user.id, title, description, priceVal, imagesJSON, categoryVal, location, statusVal, contact],
      (err, result) => {
        if (err) {
          console.error("💥 Erreur SQL:", err);
          return res.status(500).json({ error: "Erreur lors de l'insertion en base" });
        }
        res.json({ message: "Annonce créée !", adId: result.insertId });
      }
    );
  } catch (error) {
    console.error("💥 Erreur serveur:", error);
    res.status(500).json({ error: "Erreur serveur" });
  }
});

// --- READ toutes les annonces ---
router.get("/", (req, res) => {
  db.query(
    "SELECT ads.*, users.username FROM ads JOIN users ON ads.user_id = users.id ORDER BY created_at DESC",
    (err, results) => {
      if (err) return res.status(500).json({ error: err.message });

      results = results.map(ad => {
        let imagesArray = [];
        try {
          if (ad.images) {
            const parsed = JSON.parse(ad.images);
            imagesArray = Array.isArray(parsed) ? parsed : [parsed];
          }
        } catch (err) {
          imagesArray = ad.images ? [ad.images] : [];
        }
        return { ...ad, images: imagesArray };
      });

      res.json(results);
    }
  );
});

// --- READ annonce par ID ---
router.get("/:id", (req, res) => {
  const { id } = req.params;
  db.query(
    "SELECT ads.*, users.username FROM ads JOIN users ON ads.user_id = users.id WHERE ads.id = ?",
    [id],
    (err, results) => {
      if (err) return res.status(500).json({ error: err.message });
      if (results.length === 0) return res.status(404).json({ message: "Annonce non trouvée" });

      const ad = results[0];
      let imagesArray = [];
      try {
        if (ad.images) {
          const parsed = JSON.parse(ad.images);
          imagesArray = Array.isArray(parsed) ? parsed : [parsed];
        }
      } catch {
        imagesArray = ad.images ? [ad.images] : [];
      }
      ad.images = imagesArray;
      res.json(ad);
    }
  );
});

// --- READ mes annonces ---
router.get("/my/ads", authenticateToken, (req, res) => {
  db.query("SELECT * FROM ads WHERE user_id = ?", [req.user.id], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });

    results = results.map(ad => {
      let imagesArray = [];
      try {
        if (ad.images) {
          const parsed = JSON.parse(ad.images);
          imagesArray = Array.isArray(parsed) ? parsed : [parsed];
        }
      } catch {
        imagesArray = ad.images ? [ad.images] : [];
      }
      return { ...ad, images: imagesArray };
    });

    res.json(results);
  });
});

// --- UPDATE ---
router.put("/:id", authenticateToken, upload.array("images", 5), (req, res) => {
  const { id } = req.params;
  const { title, description, price, category, location, status, contact } = req.body;
  const newImages = req.files ? req.files.map(file => file.filename) : [];
  const imagesJSON = JSON.stringify(newImages);

  db.query("SELECT * FROM ads WHERE id = ?", [id], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    if (results.length === 0) return res.status(404).json({ message: "Annonce non trouvée" });

    const ad = results[0];
    if (ad.user_id !== req.user.id) return res.status(403).json({ message: "Accès refusé" });

    db.query(
      `UPDATE ads 
       SET title = ?, description = ?, price = ?, images = ?, category = ?, location = ?, status = ?, contact = ?, updated_at = NOW() 
       WHERE id = ?`,
      [title, description, price, imagesJSON, category, location, status, contact, id],
      (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Annonce mise à jour !" });
      }
    );
  });
});

// --- DELETE ---
router.delete("/:id", authenticateToken, (req, res) => {
  const { id } = req.params;
  db.query("SELECT * FROM ads WHERE id = ?", [id], (err, results) => {
    if (err) return res.status(500).json({ error: err.message });
    if (results.length === 0) return res.status(404).json({ message: "Annonce non trouvée" });

    const ad = results[0];
    if (ad.user_id !== req.user.id) return res.status(403).json({ message: "Accès refusé" });

    db.query("DELETE FROM ads WHERE id = ?", [id], (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ message: "Annonce supprimée !" });
    });
  });
});

export default router;
