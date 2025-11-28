import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

import authRoutes from "./routes/auth.js";
import adsRoutes from "./routes/ads.js";
import usersRoutes from "./routes/users.js";


dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Chemin absolu du projet
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Créer dossier uploads si inexistant
const uploadDir = join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
  console.log("✅ Dossier uploads créé !");
}

// Middlewares
app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(uploadDir)); // servir les images

// Routes
app.use("/auth", authRoutes);
app.use("/ads", adsRoutes);
app.use("/users", usersRoutes);


// Démarrage serveur
app.listen(PORT, () => {
  console.log(`✅ Serveur démarré sur http://localhost:${PORT}`);
});
