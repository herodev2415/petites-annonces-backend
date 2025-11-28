import express from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import db from "../config/db.js";
import multer from "multer";

const router = express.Router();

/* ============================
      CONFIG UPLOAD PHOTO
   ============================ */

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads"); // dossier déjà créé dans ton server.js
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + "-" + file.originalname);
  },
});

const upload = multer({ storage });

/* ============================
            REGISTER
   ============================ */

router.post("/register", async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password)
    return res
      .status(400)
      .json({ message: "Tous les champs sont obligatoires" });

  db.query("SELECT * FROM users WHERE email = ?", [email], async (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    if (rows.length > 0)
      return res.status(400).json({ message: "Email déjà utilisé" });

    const hashedPassword = await bcrypt.hash(password, 10);

    db.query(
      "INSERT INTO users (username, email, password) VALUES (?, ?, ?)",
      [username, email, hashedPassword],
      (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Utilisateur créé !", userId: result.insertId });
      }
    );
  });
});

/* ============================
              LOGIN
   ============================ */

router.post("/login", (req, res) => {
  const { email, password } = req.body;

  db.query("SELECT * FROM users WHERE email = ?", [email], async (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    if (rows.length === 0)
      return res.status(400).json({ message: "Utilisateur non trouvé" });

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match)
      return res.status(400).json({ message: "Mot de passe incorrect" });

    const token = jwt.sign(
      { id: user.id, username: user.username },
      process.env.JWT_SECRET || "monsupersecret123",
      { expiresIn: "1h" }
    );

    res.json({ token });
  });
});

/* ============================
             GET PROFIL
   ============================ */

router.get("/me", (req, res) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) return res.status(401).json({ message: "Token manquant" });

  jwt.verify(token, process.env.JWT_SECRET || "monsupersecret123", (err, user) => {
    if (err) return res.status(403).json({ message: "Token invalide" });

    db.query(
      "SELECT id, username, email, profilePictureUrl FROM users WHERE id = ?",
      [user.id],
      (err, rows) => {
        if (err) return res.status(500).json({ message: err.message });
        res.json(rows[0]);
      }
    );
  });
});

/* ============================
           UPDATE PROFIL
   ============================ */

router.put("/me", upload.single("photo"), (req, res) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) return res.status(401).json({ message: "Token manquant" });

  jwt.verify(token, process.env.JWT_SECRET || "monsupersecret123", (err, user) => {
    if (err) return res.status(403).json({ message: "Token invalide" });

    const { username, email } = req.body;
    const newPhoto = req.file ? req.file.filename : null;

    const sql = `
      UPDATE users
      SET username = ?, email = ?, profilePictureUrl = COALESCE(?, profilePictureUrl)
      WHERE id = ?
    `;

    db.query(sql, [username, email, newPhoto, user.id], (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: "Profil mis à jour !" });
    });
  });
});

export default router;
