import express from "express";
import jwt from "jsonwebtoken";
import db from "../config/db.js";
import multer from "multer";
import path from "path";

const router = express.Router();

/* =========================================
   🔐 Middleware Auth
   ========================================= */
function auth(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) return res.status(401).json({ message: "Token manquant" });

  jwt.verify(token, process.env.JWT_SECRET || "monsupersecret123", (err, user) => {
    if (err) return res.status(403).json({ message: "Token invalide" });
    req.user = user;
    next();
  });
}

/* =========================================
   🖼 Config Multer pour photo
   ========================================= */
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads"),
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname)),
});
const upload = multer({ storage });

/* =========================================
   👤 GET PROFIL
   ========================================= */
router.get("/me", auth, (req, res) => {
  db.query(
    "SELECT id, username, email, phone, profilePictureUrl FROM users WHERE id = ?",
    [req.user.id],
    (err, rows) => {
      if (err) return res.status(500).json({ message: err.message });
      if (rows.length === 0) return res.status(404).json({ message: "Utilisateur introuvable" });
      res.json(rows[0]);
    }
  );
});

/* =========================================
   📝 UPDATE PROFIL
   ========================================= */
router.put("/me", auth, (req, res) => {
  const { username, email, phone } = req.body; // ⚡ ajouter phone

  const sql = `
    UPDATE users
    SET username = ?, email = ?, phone = ?  -- ⚡ sauvegarder phone
    WHERE id = ?
  `;

  db.query(sql, [username, email, phone, req.user.id], (err) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json({ message: "Profil mis à jour", username, email, phone }); // ⚡ renvoyer phone
  });
});

/* =========================================
   📸 UPLOAD PHOTO
   ========================================= */
router.post("/upload-picture", auth, upload.single("profilePicture"), (req, res) => {
  if (!req.file) return res.status(400).json({ message: "Aucun fichier reçu" });
  const pictureUrl = `/uploads/${req.file.filename}`;

  db.query(
    "UPDATE users SET profilePictureUrl = ? WHERE id = ?",
    [pictureUrl, req.user.id],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: "Photo mise à jour", profilePictureUrl: pictureUrl });
    }
  );
});

export default router;
